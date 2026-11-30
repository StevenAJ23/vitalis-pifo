import { router } from 'expo-router';
import { BookOpen, Fingerprint, FolderOpen, HeartPulse, Stethoscope } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAccion } from '../components/hooks';
import { Aviso, Boton, Campo, Tarjeta , Cargando } from '../components/ui';
import { fechaHora } from '../domain/time';
import type { Usuario } from '../domain/types';
import * as biometria from '../security/biometria';
import { cambiarClave, ErrorAutenticacion, aActor, iniciarSesion, iniciarSesionBiometrica } from '../services/authService';
import { mensajeAccesoRapido, mensajeError } from '../services/contexto';
import { iniciarSesionEnStore, useApp, useDb, usuarioBiometrico } from '../state/app';
import { guardarAjuste } from '../repositories/ajustes';
import { AccesoEscritorio } from '../components/AccesoEscritorio';
import { abrirConsultorio, elegirConsolidacion, elegirConsultorio, ES_ESCRITORIO, useModoEscritorio } from '../state/escritorio';
import { useResponsive , colores, espacio, tipo } from '../theme';
import type React from 'react';

export default function Login() {
  return ES_ESCRITORIO ? <EntradaEscritorio /> : <LoginMovil />;
}

/** Escritorio: consultorio (usuario y contraseña sobre la bóveda cifrada) o consolidación de respaldos. */
function EntradaEscritorio() {
  const modo = useModoEscritorio();
  if (modo === 'CARGANDO') return <Cargando texto="Preparando…" />;
  if (modo === 'CONSOLIDACION') return <AccesoEscritorio />;
  if (modo === 'ELEGIR') return <EleccionEscritorio />;
  return (
    <LoginMovil
      prepararBase={abrirConsultorio}
      pie={<Boton titulo="Abrir respaldos de los celulares (solo consulta)" icono={FolderOpen} variante="fantasma" onPress={elegirConsolidacion} estilo={{ marginTop: espacio.sm }} />}
    />
  );
}

function EleccionEscritorio() {
  const { tablet } = useResponsive();
  const { ocupado, ejecutar } = useAccion();
  const [error, setError] = useState<string | null>(null);
  const opcion = (Icono: typeof Stethoscope, titulo: string, texto: string, boton: string, onPress: () => void, principal?: boolean) => (
    <Tarjeta style={{ flex: tablet ? 1 : undefined, padding: espacio.xl }}>
      <View style={[estilos.opIcono, { backgroundColor: principal ? colores.primario : colores.primarioSuave }]}>
        <Icono size={26} color={principal ? '#FFFFFF' : colores.primario} />
      </View>
      <Text style={[tipo.titulo, { fontSize: 20 }]}>{titulo}</Text>
      <Text style={[tipo.secundario, { marginVertical: espacio.sm, lineHeight: 21 }]}>{texto}</Text>
      <Boton titulo={boton} variante={principal ? 'primario' : 'secundario'} onPress={onPress} cargando={ocupado && !!principal} grande />
    </Tarjeta>
  );
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colores.fondo }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: espacio.lg }}>
      <View style={{ width: '100%', maxWidth: 980, alignSelf: 'center' }}>
        <View style={{ alignItems: 'center', marginBottom: espacio.xl }}>
          <View style={[estilos.logo, { backgroundColor: colores.primario }]}><HeartPulse size={34} color="#FFFFFF" /></View>
          <Text style={[tipo.titulo, { fontSize: 30 }]}>Vitalis Pifo · Escritorio</Text>
          <Text style={tipo.secundario}>¿Cómo va a usar este computador?</Text>
        </View>
        <View style={{ flexDirection: tablet ? 'row' : 'column', gap: espacio.md }}>
          {opcion(
            Stethoscope,
            'Consultorio',
            'Registre pacientes y atenciones desde este computador, con usuarios y contraseñas. Los datos se guardan aquí cifrados; sin contraseña no se pueden leer. También puede juntar respaldos de los celulares.',
            'Configurar consultorio',
            () => ejecutar(async () => {
              try {
                await elegirConsultorio();
              } catch (e) {
                setError(e instanceof Error ? e.message : 'No se pudo configurar.');
              }
            }),
            true,
          )}
          {opcion(
            FolderOpen,
            'Revisar datos de los celulares',
            'Abra los respaldos de los celulares para ver y analizar todo junto. No se guarda nada en este computador: los datos se borran al cerrar.',
            'Abrir respaldos',
            elegirConsolidacion,
          )}
        </View>
        {error ? <Aviso tono="peligro" texto={error} /> : null}
        <Boton titulo="¿Cómo se usa la app?" icono={BookOpen} variante="fantasma" onPress={() => router.push('/manual')} estilo={{ marginTop: espacio.md }} />
      </View>
    </ScrollView>
  );
}

function LoginMovil({ prepararBase, pie }: { prepararBase?: (usuario: string, clave: string) => Promise<void>; pie?: React.ReactNode } = {}) {
  const db = useDb();
  const app = useApp();
  const [usuario, setUsuario] = useState(app.ajustes.ultimo_usuario);
  const [clave, setClave] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pendiente, setPendiente] = useState<Usuario | null>(null);
  const [nueva, setNueva] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const { ocupado, ejecutar } = useAccion();
  const bio = usuarioBiometrico(app.ajustes);
  const [bioNombre, setBioNombre] = useState<string | null>(null);

  const entrarBiometria = () =>
    ejecutar(async () => {
      if (!bio) return;
      setError(null);
      try {
        const token = await biometria.obtenerToken(bio.id);
        const u = await iniciarSesionBiometrica(db, bio.id, token);
        iniciarSesionEnStore(u);
      } catch (e) {
        setError(mensajeAccesoRapido(e));
      }
    });

  // Si hay acceso biométrico configurado y disponible, se ofrece de inmediato al abrir.
  useEffect(() => {
    if (!bio) return;
    let vivo = true;
    void biometria.disponibilidad().then((d) => {
      if (!vivo || !d.disponible) return;
      setBioNombre(d.nombre);
      void entrarBiometria();
    });
    return () => {
      vivo = false;
    };
  }, [bio?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const entrar = () =>
    ejecutar(async () => {
      setError(null);
      try {
        if (prepararBase) {
          try {
            await prepararBase(usuario, clave); // escritorio: descifra la base del consultorio
          } catch (e) {
            setError(e instanceof Error ? e.message : 'No se pudo abrir la base del consultorio.');
            setClave('');
            return;
          }
        }
        const u = await iniciarSesion(db, usuario, clave);
        if (u.debe_cambiar_clave) {
          setPendiente(u);
          return;
        }
        setClave('');
        await guardarAjuste(db, 'ultimo_usuario', u.usuario);
        iniciarSesionEnStore(u);
      } catch (e) {
        if (e instanceof ErrorAutenticacion && e.bloqueadoHasta) setError(`${e.message} Hasta ${fechaHora(e.bloqueadoHasta)}.`);
        else setError(mensajeError(e));
        setClave('');
      }
    });

  const cambiar = () =>
    ejecutar(async () => {
      if (!pendiente) return;
      if (nueva !== confirmacion) {
        setError('Las contraseñas no coinciden.');
        return;
      }
      try {
        await cambiarClave(db, aActor(pendiente), clave, nueva);
        iniciarSesionEnStore({ ...pendiente, debe_cambiar_clave: 0 });
      } catch (e) {
        setError(mensajeError(e));
      }
    });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colores.primario }}>
      <ScrollView contentContainerStyle={estilos.cont} keyboardShouldPersistTaps="handled">
        <View style={estilos.marca}>
          <View style={estilos.logo}>
            <HeartPulse size={34} color={colores.primario} />
          </View>
          <Text style={estilos.nombre}>Vitalis Pifo</Text>
          <Text style={estilos.lema}>Registro de campaña comunitaria · funciona sin internet</Text>
        </View>
        <Tarjeta style={{ width: '100%', maxWidth: 440 }}>
          {pendiente ? (
            <>
              <Text style={tipo.subtitulo}>Cambie su contraseña temporal</Text>
              <Text style={[tipo.secundario, { marginBottom: espacio.md }]}>Mínimo 8 caracteres, con letras y números.</Text>
              <Campo etiqueta="Nueva contraseña" value={nueva} onChangeText={setNueva} secureTextEntry autoCapitalize="none" />
              <Campo etiqueta="Confirmar contraseña" value={confirmacion} onChangeText={setConfirmacion} secureTextEntry autoCapitalize="none" />
              {error ? <Aviso tono="peligro" texto={error} /> : null}
              <Boton titulo="Guardar y entrar" onPress={cambiar} cargando={ocupado} deshabilitado={!nueva || !confirmacion} grande />
            </>
          ) : (
            <>
              <Text style={[tipo.subtitulo, { marginBottom: espacio.md }]}>Iniciar sesión</Text>
              <Campo etiqueta="Usuario" value={usuario} onChangeText={setUsuario} autoCapitalize="none" autoCorrect={false} textContentType="username" returnKeyType="next" />
              <Campo etiqueta="Contraseña" value={clave} onChangeText={setClave} secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="password" onSubmitEditing={entrar} returnKeyType="go" />
              {error ? <Aviso tono="peligro" texto={error} /> : null}
              <Boton titulo="Entrar" onPress={entrar} cargando={ocupado} deshabilitado={!usuario || !clave} grande />
              {bio && bioNombre ? (
                <Boton
                  titulo={`Entrar con ${bioNombre}${bio.nombre ? ` · ${bio.nombre.split(' ')[0]}` : ''}`}
                  icono={Fingerprint}
                  variante="secundario"
                  grande
                  onPress={entrarBiometria}
                  deshabilitado={ocupado}
                  estilo={{ marginTop: espacio.sm }}
                />
              ) : null}
              <Boton titulo="¿Cómo se usa la app?" icono={BookOpen} variante="fantasma" onPress={() => router.push('/manual')} estilo={{ marginTop: espacio.sm }} />
              <Text style={[tipo.nota, { marginTop: espacio.md, textAlign: 'center' }]}>
                {ES_ESCRITORIO
                  ? 'Consultorio · datos cifrados en este computador (AES-256-GCM)'
                  : app.cifrado.sqlcipher
                    ? `Base cifrada · SQLCipher ${app.cifrado.version}`
                    : 'Atención: base sin cifrado verificado (use la compilación nativa)'}
              </Text>
            </>
          )}
          {pie}
        </Tarjeta>
      </ScrollView>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  opIcono: { width: 54, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: espacio.md },
  cont: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: espacio.lg },
  marca: { alignItems: 'center', marginBottom: espacio.xl },
  logo: { width: 68, height: 68, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', marginBottom: espacio.md },
  nombre: { color: '#FFFFFF', fontSize: 30, fontWeight: '800' },
  lema: { color: '#CFE6E2', fontSize: 14, marginTop: 4, textAlign: 'center' },
});

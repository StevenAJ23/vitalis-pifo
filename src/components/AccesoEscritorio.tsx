import { CircleCheck, CircleX, FileLock2, FlaskConical, FolderOpen, HeartPulse, MonitorSmartphone, ShieldCheck, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { elegirVariosArchivosTexto } from '../platform/files';
import type { ResultadoImportacion } from '../services/backupService';
import { abrirDemostracion, abrirRespaldos, USUARIO_ESCRITORIO } from '../state/escritorio';
import { iniciarSesionEnStore, recargarAjustes, useDb } from '../state/app';
import { colores, espacio, radio, tipo, useResponsive } from '../theme';
import { useAccion } from './hooks';
import { Aviso, Boton, Campo, Tarjeta } from './ui';

interface Archivo {
  nombre: string;
  texto: string;
  etiqueta: string;
  frase: string;
}

/**
 * Pantalla de entrada de la versión de escritorio: se abren los respaldos cifrados de los celulares (con su clave)
 * y se consolidan en memoria. Sin respaldo y clave no hay acceso a datos.
 */
export function AccesoEscritorio({ dentroDeSesion, onListo }: { dentroDeSesion?: boolean; onListo?: (r: ResultadoImportacion[]) => void }) {
  const db = useDb();
  const { tablet } = useResponsive();
  const { ocupado, ejecutar } = useAccion();
  const [archivos, setArchivos] = useState<Archivo[]>([]);
  const [claveComun, setClaveComun] = useState('');
  const [resultados, setResultados] = useState<ResultadoImportacion[]>([]);
  const [error, setError] = useState<string | null>(null);

  const elegir = () =>
    ejecutar(async () => {
      setError(null);
      try {
        const nuevos = await elegirVariosArchivosTexto();
        setArchivos((prev) => [
          ...prev,
          ...nuevos.filter((n) => !prev.some((p) => p.nombre === n.nombre)).map((n) => ({ nombre: n.nombre, texto: n.contenido, etiqueta: '', frase: '' })),
        ]);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'No se pudieron leer los archivos.');
      }
    });

  const abrir = () =>
    ejecutar(async () => {
      setError(null);
      const r = await abrirRespaldos(
        db,
        archivos.map((a) => ({ nombre: a.nombre, texto: a.texto, frase: a.frase || claveComun, etiqueta: a.etiqueta.trim() || undefined })),
      );
      setResultados(r);
      const fallidos = archivos.filter((a) => r.find((x) => x.archivo === a.nombre && !x.ok));
      setArchivos(fallidos);
      if (r.some((x) => x.ok)) {
        await recargarAjustes();
        if (onListo) onListo(r);
        else iniciarSesionEnStore(USUARIO_ESCRITORIO);
      }
    });

  const demo = () =>
    ejecutar(async () => {
      try {
        await abrirDemostracion(db);
        await recargarAjustes();
        iniciarSesionEnStore(USUARIO_ESCRITORIO);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'No se pudo generar la demostración.');
      }
    });

  const formulario = (
    <Tarjeta style={{ width: '100%', maxWidth: 560 }}>
      <Text style={[tipo.subtitulo, { marginBottom: 4 }]}>{dentroDeSesion ? 'Agregar más respaldos' : 'Abrir respaldos de los celulares'}</Text>
      <Text style={[tipo.secundario, { marginBottom: espacio.md }]}>
        Elija uno o varios archivos .vpbak (uno por teléfono) y escriba la clave de respaldo. Los datos se juntan por paciente, sin duplicar.
      </Text>
      <Boton titulo="Elegir archivos .vpbak" icono={FolderOpen} variante="secundario" onPress={elegir} cargando={ocupado && archivos.length === 0} />
      {archivos.map((a, i) => (
        <View key={a.nombre} style={estilos.archivo}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.sm, marginBottom: espacio.sm }}>
            <FileLock2 size={18} color={colores.primario} />
            <Text style={[tipo.cuerpo, { flex: 1, fontWeight: '600' }]} numberOfLines={1}>{a.nombre}</Text>
            <Boton titulo="" icono={Trash2} variante="fantasma" compacto etiquetaAccesible={`Quitar ${a.nombre}`} onPress={() => setArchivos((p) => p.filter((_, k) => k !== i))} />
          </View>
          <Campo
            etiqueta="Nombre del teléfono (opcional)"
            value={a.etiqueta}
            onChangeText={(t) => setArchivos((p) => p.map((x, k) => (k === i ? { ...x, etiqueta: t } : x)))}
            placeholder="Ej. Celular de Francisco"
          />
          {resultados.find((r) => r.archivo === a.nombre && !r.ok) ? (
            <Campo
              etiqueta="Clave de este respaldo"
              value={a.frase}
              onChangeText={(t) => setArchivos((p) => p.map((x, k) => (k === i ? { ...x, frase: t } : x)))}
              secureTextEntry
              autoCapitalize="none"
              error={resultados.find((r) => r.archivo === a.nombre)?.mensaje}
            />
          ) : null}
        </View>
      ))}
      {archivos.length > 0 ? (
        <>
          <Campo etiqueta="Clave de respaldo" value={claveComun} onChangeText={setClaveComun} secureTextEntry autoCapitalize="none" ayuda="Si cada teléfono usa una clave distinta, la app le pedirá la que falte." onSubmitEditing={abrir} />
          <Boton titulo={`Abrir ${archivos.length} respaldo(s)`} icono={ShieldCheck} grande onPress={abrir} cargando={ocupado} deshabilitado={!claveComun && archivos.every((a) => !a.frase)} />
        </>
      ) : null}
      {resultados.length > 0 ? (
        <View style={{ marginTop: espacio.md }}>
          {resultados.map((r) => (
            <View key={r.archivo} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginBottom: 6 }}>
              {r.ok ? <CircleCheck size={18} color={colores.exito} /> : <CircleX size={18} color={colores.peligro} />}
              <Text style={[tipo.secundario, { flex: 1 }]}>
                {r.archivo}: {r.ok ? `${r.dispositivo ?? 'importado'} · ${r.registros?.pacientes ?? 0} pacientes nuevos, ${r.registros?.atenciones ?? 0} atenciones` : r.mensaje}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {error ? <Aviso tono="peligro" texto={error} /> : null}
      {!dentroDeSesion ? (
        <Boton titulo="Ver demostración con datos ficticios" icono={FlaskConical} variante="fantasma" onPress={demo} deshabilitado={ocupado} estilo={{ marginTop: espacio.md }} />
      ) : null}
    </Tarjeta>
  );

  if (dentroDeSesion) return formulario;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colores.fondo }} contentContainerStyle={estilos.cont} keyboardShouldPersistTaps="handled">
      <View style={[estilos.fila, { flexDirection: tablet ? 'row' : 'column' }]}>
        <View style={[estilos.marca, tablet && { flex: 1, maxWidth: 460 }]}>
          <View style={estilos.logo}><HeartPulse size={34} color={colores.primario} /></View>
          <Text style={estilos.nombre}>Vitalis Pifo</Text>
          <Text style={estilos.subtitulo}>Escritorio · consolidación y análisis</Text>
          <View style={{ gap: espacio.sm, marginTop: espacio.lg }}>
            {[
              { icono: MonitorSmartphone, texto: 'Junte los respaldos de todos los celulares de la brigada en una sola vista.' },
              { icono: ShieldCheck, texto: 'Los datos se abren solo en la memoria de este navegador y se borran al cerrar o recargar la página. No se envían a ningún servidor.' },
              { icono: FileLock2, texto: 'Sin el respaldo cifrado y su clave no se puede ver ningún dato.' },
            ].map(({ icono: I, texto }) => (
              <View key={texto} style={{ flexDirection: 'row', gap: espacio.sm, alignItems: 'flex-start' }}>
                <I size={18} color="#CFE6E2" />
                <Text style={estilos.punto}>{texto}</Text>
              </View>
            ))}
          </View>
        </View>
        <View style={{ flex: tablet ? 1 : undefined, alignItems: 'center', width: '100%' }}>{formulario}</View>
      </View>
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  cont: { flexGrow: 1, justifyContent: 'center', padding: espacio.lg },
  fila: { gap: espacio.xl, alignItems: 'stretch', width: '100%', maxWidth: 1100, alignSelf: 'center' },
  marca: { backgroundColor: colores.primario, borderRadius: 24, padding: espacio.xl, justifyContent: 'center' },
  logo: { width: 64, height: 64, borderRadius: 18, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', marginBottom: espacio.md },
  nombre: { color: '#FFFFFF', fontSize: 32, fontWeight: '800' },
  subtitulo: { color: '#CFE6E2', fontSize: 16, marginTop: 2 },
  punto: { color: '#FFFFFF', fontSize: 14, flex: 1, lineHeight: 20 },
  archivo: { borderWidth: 1, borderColor: colores.borde, borderRadius: radio.md, padding: espacio.md, marginTop: espacio.md },
});

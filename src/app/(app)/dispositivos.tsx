import { Stack } from 'expo-router';
import { Smartphone } from 'lucide-react-native';
import { Text, View } from 'react-native';
import { useCarga } from '../../components/hooks';
import { Cargando, DatoFila, ErrorVista, Insignia, Pantalla, Tarjeta, Vacio } from '../../components/ui';
import { fechaHora } from '../../domain/time';
import { listarConConteos } from '../../repositories/dispositivos';
import { exigir } from '../../security/permissions';
import { useActor, useApp, useDb } from '../../state/app';
import { colores, espacio, tipo, useResponsive } from '../../theme';

/** Teléfonos de origen de los registros consolidados y cuántos datos aportó cada uno. */
export default function Dispositivos() {
  const db = useDb();
  const actor = useActor();
  const { ajustes } = useApp();
  const { tablet } = useResponsive();
  const { datos, error, recargar } = useCarga(async () => {
    exigir(actor.rol, 'estadisticas.ver');
    const lista = await listarConConteos(db);
    const sinOrigen = await db.get<{ p: number; a: number }>(
      'SELECT (SELECT COUNT(*) FROM pacientes WHERE dispositivo_id IS NULL) AS p, (SELECT COUNT(*) FROM atenciones WHERE dispositivo_id IS NULL AND anulado_at IS NULL) AS a',
    );
    return { lista, sinOrigen };
  }, []);

  if (error) return <Pantalla><ErrorVista mensaje={error} reintentar={recargar} /></Pantalla>;
  if (!datos) return <Pantalla><Cargando /></Pantalla>;
  return (
    <Pantalla>
      <Stack.Screen options={{ title: 'Teléfonos de origen' }} />
      {datos.lista.length === 0 ? (
        <Vacio icono={Smartphone} titulo="Sin teléfonos registrados" mensaje="Aparecen al registrar datos o al importar respaldos." />
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 }}>
          {datos.lista.map((d) => (
            <View key={d.id} style={{ width: tablet ? '50%' : '100%', padding: 6 }}>
              <Tarjeta style={{ marginBottom: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.md, marginBottom: espacio.sm }}>
                  <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: colores.primarioSuave, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ color: colores.primario, fontWeight: '800', fontSize: 20 }}>{d.letra}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={tipo.subtitulo}>{d.nombre || `Teléfono ${d.letra}`}</Text>
                    <Text style={tipo.nota}>{d.id === ajustes.dispositivo_id ? 'Este teléfono' : d.ultimo_respaldo ? `Respaldo del ${fechaHora(d.ultimo_respaldo)}` : 'Importado'}</Text>
                  </View>
                  {d.id === ajustes.dispositivo_id ? <Insignia texto="Este equipo" tono="primario" /> : null}
                </View>
                <DatoFila etiqueta="Pacientes registrados" valor={String(d.pacientes)} />
                <DatoFila etiqueta="Atenciones" valor={String(d.atenciones)} />
                <DatoFila etiqueta="Recorridos GPS" valor={String(d.rutas)} />
              </Tarjeta>
            </View>
          ))}
        </View>
      )}
      {datos.sinOrigen && (datos.sinOrigen.p > 0 || datos.sinOrigen.a > 0) ? (
        <Text style={[tipo.nota, { marginTop: espacio.md }]}>
          {datos.sinOrigen.p} paciente(s) y {datos.sinOrigen.a} atención(es) se registraron antes de la versión 0.4 y no tienen teléfono de origen.
        </Text>
      ) : null}
    </Pantalla>
  );
}

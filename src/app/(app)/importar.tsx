import { router, Stack } from 'expo-router';
import { Smartphone } from 'lucide-react-native';
import { AccesoEscritorio } from '../../components/AccesoEscritorio';
import { Boton, Pantalla, notificar } from '../../components/ui';
import { espacio } from '../../theme';

/** Escritorio: agregar respaldos de más teléfonos a la sesión (fusión por UUID, sin duplicar). */
export default function Importar() {
  return (
    <Pantalla>
      <Stack.Screen options={{ title: 'Agregar respaldos' }} />
      <AccesoEscritorio
        dentroDeSesion
        onListo={(r) => notificar(`${r.filter((x) => x.ok).length} respaldo(s) agregados`)}
      />
      <Boton titulo="Ver teléfonos de origen" icono={Smartphone} variante="fantasma" onPress={() => router.push('/dispositivos')} estilo={{ marginTop: espacio.md }} />
    </Pantalla>
  );
}

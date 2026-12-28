import type { ResumoSala } from '@/lib/api';
import { Emblema, Grupo, Linha } from './base';

export function ListaDeEscolha({ salas, aoEscolher }: { salas: ResumoSala[]; aoEscolher: (id: string) => void }) {
  return (
    <Grupo>
      {salas.map((s, i) => <Linha key={s.id} primeira={i === 0} titulo={s.name} inicio={<Emblema icone={s.icon} cor={s.color} />} onPress={() => aoEscolher(s.id)} />)}
    </Grupo>
  );
}

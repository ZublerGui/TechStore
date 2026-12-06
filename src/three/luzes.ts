// Iluminação compartilhada (runtime e offline). Ambiente procedural (RoomEnvironment): nenhum HDRI baixado.
// "Luz vinda de baixo, como PCB": key neutra em cima + preenchimento verde por baixo. Dono: motion.
import { AmbientLight, DirectionalLight, PMREMGenerator } from 'three';
import type { Scene, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { colorDoToken } from './paleta.ts';

export function iluminar(cena: Scene, renderer: WebGLRenderer): () => void {
  const pmrem = new PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  cena.environment = env;
  cena.environmentIntensity = 0.95;

  const key = new DirectionalLight(colorDoToken('--text'), 3.2);
  key.position.set(-18, 26, 30);
  cena.add(key);

  const baixo = new DirectionalLight(colorDoToken('--green-hi'), 2.6);
  baixo.position.set(10, -30, 12);
  cena.add(baixo);

  const recorte = new DirectionalLight(colorDoToken('--green'), 1.4);
  recorte.position.set(26, 8, -24);
  cena.add(recorte);

  cena.add(new AmbientLight(colorDoToken('--bg-4'), 0.6));

  return () => {
    env.dispose();
    pmrem.dispose();
  };
}

// Quality gate do agent team (seção 10). Roda ao concluir tarefa.
// Exit 2 bloqueia a conclusão e devolve o stderr ao teammate. Nunca roda build (disputa por dist/).
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const steps = [['check', 'npm run check']];
// validate:catalog só existe depois da tarefa C1.
if (existsSync(resolve(root, 'scripts', 'validate-catalog.ts'))) {
  steps.push(['validate:catalog', 'npm run validate:catalog']);
}

for (const [name, cmd] of steps) {
  try {
    execSync(cmd, { cwd: root, stdio: 'pipe', encoding: 'utf8', timeout: 240_000 });
  } catch (err) {
    const out = `${err.stdout ?? ''}\n${err.stderr ?? ''}`.trim();
    process.stderr.write(
      `Quality gate falhou em "npm run ${name}". Corrija antes de concluir a tarefa ` +
      `(se o erro for em arquivo de outro dono, avise o dono e o lead):\n\n${out.slice(-4000)}\n`,
    );
    process.exit(2);
  }
}
process.exit(0);

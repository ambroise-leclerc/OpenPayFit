// Lance l'API et l'interface en développement, et les arrête ensemble.
import { spawn } from 'node:child_process';

const processus = ['@openpayfit/api', '@openpayfit/web'].map((paquet) =>
  spawn('npm', ['run', 'dev', '-w', paquet], { stdio: 'inherit' }),
);

const arreter = () => processus.forEach((enfant) => enfant.kill('SIGTERM'));
process.on('SIGINT', arreter);
process.on('SIGTERM', arreter);
for (const enfant of processus) {
  enfant.on('exit', (code) => {
    arreter();
    process.exitCode ||= code ?? 0;
  });
}

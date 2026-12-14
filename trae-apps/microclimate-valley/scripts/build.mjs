import { main } from '@byted-trae/trae-app-tools/cli';

/** Build entry shared with npm commands; the tools own compilation. */
process.exitCode = await main([ 'build', ...process.argv.slice(2) ]);

import { realpathSync } from 'fs';
// three.js and the physics engine get their own files, so a game update doesn't make players download them again
const groups = [{ name: 'physics', test: /[\\/]node_modules[\\/]@dimforge[\\/]/ }, { name: 'three', test: /[\\/]node_modules[\\/]three[\\/]/ }];
export default { base: './', build: { target: 'es2022', chunkSizeWarningLimit: 5000, rolldownOptions: { output: { codeSplitting: { groups } } } }, cacheDir: process.env.VITE_CACHE || '.vite', server: { port: 5180, fs: { allow: ['.', realpathSync('node_modules')] } } };

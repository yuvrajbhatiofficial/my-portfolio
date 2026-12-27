const { Config } = require('@remotion/cli/config'); const path = require('path');
const P = process.env.SITE || path.resolve(__dirname, '..');
Config.setChromiumOpenGlRenderer('angle'); Config.setOverwriteOutput(true);
Config.overrideWebpackConfig((c) => ({ ...c, resolve: { ...c.resolve, alias: { ...c.resolve.alias, '@site': path.join(P, 'src'), 'three/addons': path.join(P, 'node_modules/three/examples/jsm'), 'three$': path.join(P, 'node_modules/three/build/three.module.js') } } }));

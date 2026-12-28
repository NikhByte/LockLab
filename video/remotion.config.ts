import { Config } from '@remotion/cli/config';

Config.setEntryPoint('src/index.ts');
Config.setRspack(true);
Config.setVideoImageFormat('jpeg');
Config.setOverwriteOutput(true);

// The video uses LockLab's own engine and words from ../src. Those files must share this folder's icons and React.
const here = process.cwd();
Config.overrideBundlerConfig((config) => ({
  ...config,
  resolve: {
    ...config.resolve,
    alias: { ...config.resolve?.alias, 'lucide-react': `${here}/node_modules/lucide-react`, react: `${here}/node_modules/react` },
  },
}));

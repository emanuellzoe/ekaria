// PM2 on a VPS: pm2 start ecosystem.config.cjs
module.exports = {
  apps: [
    {
      name: "ekaria-agent",
      cwd: "./apps/agent",
      script: "node_modules/.bin/tsx",
      args: "--env-file=../../.env src/index.ts",
      autorestart: true,
      max_restarts: 50,
      restart_delay: 5000,
    },
  ],
};

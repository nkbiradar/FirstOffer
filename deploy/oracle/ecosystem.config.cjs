// PM2 process file. Secrets live in /opt/firstoffer/app/.env.production.local
// (never committed); Next.js loads that file itself at build and start.
module.exports = {
  apps: [
    {
      name: "firstoffer",
      cwd: "/opt/firstoffer/app",
      script: "node_modules/next/dist/bin/next",
      args: "start -p 3000 -H 127.0.0.1",
      env: { NODE_ENV: "production", ORACLE_HOST: "1" },
      instances: 1,
      max_memory_restart: "3G",
      out_file: "/var/log/firstoffer/app.log",
      error_file: "/var/log/firstoffer/app-error.log",
      time: true,
    },
  ],
};

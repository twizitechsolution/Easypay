module.exports = {
  apps: [
    {
      name: 'easypay-api',
      script: './server/server.js',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
        PORT: 5050,
        A1TOPUP_MODE: 'live'
        // Optional: uncomment and set your A1Topup credentials here, or save them in Admin Panel -> System Settings
        // A1TOPUP_USERNAME: '505991',
        // A1TOPUP_PWD: 'YOUR_A1TOPUP_PASSWORD',
        // A1TOPUP_TOKEN: 'YOUR_A1TOPUP_TOKEN'
      }
    }
  ]
};

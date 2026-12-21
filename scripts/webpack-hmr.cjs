// Next 16.4.6 broadcasts its connection handshake to every Webpack HMR client.
// A tab that receives another tab's newer hash treats it as a server restart.
function targetWebpackHandshake(WebpackHotMiddleware) {
  return class extends WebpackHotMiddleware {
    constructor(...args) {
      super(...args);
      const onHMR = this.onHMR;
      this.onHMR = (client, requestId) => {
        const publish = this.publish;
        this.publish = message => {
          if (message.type === 'sync') this.publishToClient(client, message);
          else publish(message);
        };
        try {
          return onHMR(client, requestId);
        } finally {
          this.publish = publish;
        }
      };
    }
  };
}

module.exports = { targetWebpackHandshake };

if (process.env.__NEXT_DEV_SERVER === '1' && require('next/package.json').version === '16.4.6') {
  const modulePath = require.resolve('next/dist/server/dev/hot-middleware');
  const original = require(modulePath);
  require.cache[modulePath].exports = {
    ...original,
    WebpackHotMiddleware: targetWebpackHandshake(original.WebpackHotMiddleware),
  };
}

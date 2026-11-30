import { Zernio } from '@zernio/node';

const apiKey = process.env.ZERNIO_API_KEY || process.env.zernio_api_key || "";
if (!apiKey) {
    console.warn('[Zernio] Warning: ZERNIO_API_KEY is not set. Zernio features will not work.');
}

const zernio = new Zernio({
    apiKey,
    baseURL: "https://zernio.com/api"
});

export default zernio;

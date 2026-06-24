import {Zernio} from '@zernio/node';

const zernio = new Zernio(
    {apiKey:process.env.zernio_api_key || "",
    baseURL:"https://zernio.com/api"
    }

); // uses ZERNIO_API_KEY env var


export default zernio


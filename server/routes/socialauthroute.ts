


import express from 'express';
import { generateAuthUrl, syncAccounts } from '../controllers/socialAuth.js';
import {autmiddleware} from "../middleware/authmiddleware.js";

const socialauthrouter = express.Router();

socialauthrouter.get('/:platform/url',autmiddleware,generateAuthUrl);
socialauthrouter.get('/sync',autmiddleware,syncAccounts);

export default socialauthrouter;
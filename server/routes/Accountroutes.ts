import express from "express";
import {deleteAccount,addAccount,getAccounts} from "../controllers/Accountcontrollers.js";
import {autmiddleware} from '../middleware/authmiddleware.js';

const AccountRouter = express.Router();


AccountRouter.get("/",autmiddleware,getAccounts);
AccountRouter.post("/",autmiddleware,addAccount);
AccountRouter.delete('/:id',autmiddleware,deleteAccount);

export default AccountRouter;

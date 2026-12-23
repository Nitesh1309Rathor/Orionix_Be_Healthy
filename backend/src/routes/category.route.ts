import { Router } from 'express';
import * as categoryController from '../controller/category.controller.js';

const categoryRouter = Router();
categoryRouter.get('/', categoryController.list);
categoryRouter.get('/:slug', categoryController.get);
export default categoryRouter;

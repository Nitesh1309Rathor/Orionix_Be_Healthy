import { Router } from 'express';
import * as productController from '../controller/product.controller.js';

const productRouter = Router();
productRouter.get('/', productController.list);
productRouter.get('/:slug', productController.get);
export default productRouter;

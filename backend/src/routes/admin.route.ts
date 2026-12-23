import express, { Router } from 'express';
import * as orders from '../controller/order.controller.js';
import { requireAuth, requireAdmin } from '../middlewares/auth.middleware.js';
import * as admin from '../controller/admin-catalogue.controller.js';
import { maxProductImageBytes, uploadProductImage } from '../controller/product-image.controller.js';

const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);
adminRouter.post('/product-images', express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: maxProductImageBytes }), uploadProductImage);
adminRouter.get('/orders', orders.listAdmin);
adminRouter.patch('/orders/:orderNumber/status', orders.changeStatus);
adminRouter.patch('/orders/:orderNumber/payment', orders.collectPayment);
adminRouter.get('/products', admin.listProducts);
adminRouter.post('/products', admin.createProduct);
adminRouter.patch('/products/:slug', admin.updateProduct);
adminRouter.post('/categories', admin.createCategory);
adminRouter.patch('/categories/:slug', admin.updateCategory);
export default adminRouter;

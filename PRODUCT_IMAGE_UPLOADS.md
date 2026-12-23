# Product image uploads

1. In the Supabase project, create a public Storage bucket named `product-images`. Only put publicly visible storefront images in it. Do not grant anonymous upload or write access.
2. Set `SUPABASE_URL` to the project URL shown in Supabase, such as `https://PROJECT_REF.supabase.co`.
3. Set `SUPABASE_STORAGE_KEY` to the project's server-side secret key or legacy `service_role` key. Store it only in the backend environment, never in the frontend or Git.
4. Deploy the updated backend and frontend. The frontend does not need the storage key.
5. In **Admin → Products → Edit** (or **Add product**), choose or drop JPEG, PNG or WebP files up to 5 MB each. Reorder or remove previews, then save the product.

Uploads are stored immediately. Saving the product associates the URLs with it. Removing a preview does not delete the underlying Storage object. Clean up unused uploads in Supabase Storage after confirming no products reference them.

The backend endpoint requires an admin session. The bucket is public for reading so customers can see product images.

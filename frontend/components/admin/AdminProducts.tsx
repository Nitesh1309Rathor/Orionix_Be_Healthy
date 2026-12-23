"use client";

import { Package, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatPrice } from "@/lib/api";
import type { AdminProduct } from "@/lib/types";

export function AdminProducts({
  products,
  query,
  onQueryChange,
  onAdd,
  onEdit,
}: {
  products: AdminProduct[];
  query: string;
  onQueryChange: (value: string) => void;
  onAdd: () => void;
  onEdit: (product: AdminProduct) => void;
}) {
  const visible = products.filter((product) => `${product.name} ${product.slug} ${product.sku ?? ""}`.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <Card className="dashboard-panel">
      <div className="dashboard-panel-heading">
        <div>
          <h2>Product catalogue</h2>
          <p>
            {visible.length} {visible.length === 1 ? "product" : "products"}
          </p>
        </div>
        <Button onClick={onAdd}>
          <Plus size={16} /> Add product
        </Button>
      </div>
      <div className="dashboard-search">
        <Search size={17} aria-hidden="true" />
        <Input aria-label="Search products" placeholder="Search by name, slug or SKU" value={query} onChange={(event) => onQueryChange(event.target.value)} />
      </div>
      {visible.length ? (
        <Table className="dashboard-table">
          <TableHeader>
            <TableRow>
              <TableHead>Product</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Price</TableHead>
              <TableHead>Stock</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((product) => (
              <TableRow key={product.id}>
                <TableCell>
                  <div className="dashboard-product-cell">
                    <div className="dashboard-thumb">{product.images[0] ? <img src={product.images[0].url} alt="" /> : <Package size={18} />}</div>
                    <div>
                      <strong>{product.name}</strong>
                      <small>{product.sku || product.slug}</small>
                    </div>
                  </div>
                </TableCell>
                <TableCell>{product.category?.name || "Uncategorized"}</TableCell>
                <TableCell>{formatPrice(product.pricePaise)}</TableCell>
                <TableCell>
                  <span className={product.stock === 0 ? "dashboard-badge warning" : "dashboard-badge"}>{product.stock}</span>
                </TableCell>
                <TableCell>
                  <span className={product.isActive ? "dashboard-status visible" : "dashboard-status"}>{product.isActive ? "Visible" : "Hidden"}</span>
                </TableCell>
                <TableCell>
                  <Button variant="ghost" onClick={() => onEdit(product)}>
                    Edit
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <p className="dashboard-empty">No products found.</p>
      )}
    </Card>
  );
}

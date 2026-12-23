"use client";

import { Boxes, CircleAlert, Package, Tags } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { AdminProduct, Category } from "@/lib/types";

export function AdminOverview({
  products,
  categories,
  onManage,
  onEdit,
}: {
  products: AdminProduct[];
  categories: Category[];
  onManage: () => void;
  onEdit: (product: AdminProduct) => void;
}) {
  const lowStock = products.filter((product) => product.isActive && product.stock > 0 && product.stock <= 5);
  const outOfStock = products.filter((product) => product.isActive && product.stock === 0);
  const inventory = [...outOfStock, ...lowStock];
  return (
    <>
      <div className="dashboard-stats">
        {[
          { label: "Total products", value: products.length, icon: Package, note: "All catalogue products" },
          { label: "Categories", value: categories.length, icon: Tags, note: "Available in your store" },
          { label: "Low stock", value: lowStock.length, icon: Boxes, note: "Active products, 1 to 5 left" },
          { label: "Out of stock", value: outOfStock.length, icon: CircleAlert, note: "Active products with no stock" },
        ].map((stat) => (
          <Card className="dashboard-stat" key={stat.label}>
            <CardHeader className="dashboard-stat-header">
              <CardTitle>{stat.label}</CardTitle>
              <span>
                <stat.icon size={18} />
              </span>
            </CardHeader>
            <CardContent className="dashboard-stat-content">
              <strong>{stat.value}</strong>
              <p>{stat.note}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className="dashboard-panel">
        <div className="dashboard-panel-heading">
          <div>
            <h2>Inventory to review</h2>
            <p>Active products with five or fewer units.</p>
          </div>
          <Button variant="outline" onClick={onManage}>
            Manage products
          </Button>
        </div>
        {inventory.length ? (
          <Table className="dashboard-table">
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Stock</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {inventory.map((product) => (
                <TableRow key={product.id}>
                  <TableCell className="dashboard-product-name">{product.name}</TableCell>
                  <TableCell>{product.category?.name || "Uncategorized"}</TableCell>
                  <TableCell>
                    <span className={product.stock === 0 ? "dashboard-badge warning" : "dashboard-badge"}>
                      {product.stock === 0 ? "Out of stock" : `${product.stock} left`}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="default" onClick={() => onEdit(product)}>
                      Edit
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="dashboard-empty">No low-stock products to review.</p>
        )}
      </Card>
    </>
  );
}

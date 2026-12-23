"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { AdminProduct, Category } from "@/lib/types";

export function AdminCategories({
  products,
  categories,
  onAdd,
  onEdit,
}: {
  products: AdminProduct[];
  categories: Category[];
  onAdd: () => void;
  onEdit: (category: Category) => void;
}) {
  return (
    <Card className="dashboard-panel">
      <div className="dashboard-panel-heading">
        <div>
          <h2>Store categories</h2>
          <p>Organize products in your store.</p>
        </div>
        <Button onClick={onAdd}>
          <Plus size={16} /> Add category
        </Button>
      </div>
      {categories.length ? (
        <Table className="dashboard-table">
          <TableHeader>
            <TableRow>
              <TableHead>Category</TableHead>
              <TableHead>Slug</TableHead>
              <TableHead>Products</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {categories.map((category) => (
              <TableRow key={category.id}>
                <TableCell className="dashboard-product-name">{category.name}</TableCell>
                <TableCell>{category.slug}</TableCell>
                <TableCell>{products.filter((product) => product.category?.id === category.id).length}</TableCell>
                <TableCell>
                  <Button variant="ghost" onClick={() => onEdit(category)}>
                    Edit
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <p className="dashboard-empty">No categories yet.</p>
      )}
    </Card>
  );
}

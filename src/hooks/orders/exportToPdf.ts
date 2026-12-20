// src/utils/orders/exportToPdf.ts
"use client";
 

import type { OrderWithTotal } from "@/types/orders";

export async function exportOrdersToPdf(orders: OrderWithTotal[]) {
  if (!orders.length) return;
  const { default: jsPDF } = await import("jspdf");

  const doc = new jsPDF({
    orientation: "p",
    unit: "mm",
    format: "a4",
  });

  const title = "Sifarişlər Hesabatı";
  doc.setFontSize(16);
  doc.text(title, 10, 15);

  doc.setFontSize(10);
  doc.text(
    `Tarix: ${new Date().toLocaleString("az-AZ")}`,
    10,
    22
  );

  let y = 30;

  orders.forEach((o, idx) => {
    if (y > 280) {
      doc.addPage();
      y = 20;
    }

    doc.setFont(doc.getFont().fontName, "bold");
    doc.text(`#${o.id.slice(0, 8).toUpperCase()}`, 10, y);
    doc.setFont(doc.getFont().fontName, "normal");
    doc.text(`Müştəri: ${o.customerName ?? "Anonim"}`, 40, y);
    doc.text(
      `Məbləğ: ${Number(o.total).toFixed(2)} ₼  | Status: ${o.status}`,
      10,
      y + 5
    );
    doc.text(
      `Tarix: ${new Date(o.createdAt).toLocaleString("az-AZ")}`,
      10,
      y + 10
    );

    y += 16;

    if (idx < orders.length - 1) {
      doc.setDrawColor(200);
      doc.line(10, y, 200, y);
      y += 4;
    }
  });

  doc.save(`orders_${new Date().toISOString()}.pdf`);
}

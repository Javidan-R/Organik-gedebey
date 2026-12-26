import { Truck, Store, ShieldCheck } from 'lucide-react';

const assurances = [
  { icon: Truck, title: 'Ünvana çatdırılma', description: 'Çatdırılma haqqı ünvanınıza görə hesablanır.' },
  { icon: Store, title: 'Mağazadan təhvil', description: 'Uyğun tarix və vaxtı sifariş zamanı seçin.' },
  { icon: ShieldCheck, title: 'Ödəniş rahatlığı', description: 'Təhvil zamanı nağd və ya bank köçürməsi.' },
] as const;

export function CartAssurance() {
  return (
    <section className="ui-panel grid gap-3 p-4 sm:grid-cols-3 sm:p-5" aria-label="Sifariş və təhvil məlumatları">
      {assurances.map(({ icon: Icon, title, description }) => (
        <div key={title} className="flex min-w-0 items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-ui bg-store-tint text-store-brand">
            <Icon size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="font-semibold text-store-ink">{title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-store-muted">{description}</p>
          </div>
        </div>
      ))}
    </section>
  );
}

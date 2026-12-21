import type { LucideIcon } from 'lucide-react';
import { motion } from '@/lib/motion';
import { ShoppingBag, MapPin, Truck, Smile, ArrowRight } from 'lucide-react';

interface Step {
  icon: LucideIcon;
  title: string;
  description: string;
  color: string;
}

const steps: Step[] = [
  {
    icon: ShoppingBag,
    title: 'Seç',
    description: 'Məhsulları seçin',
    color: 'bg-emerald-500',
  },
  {
    icon: MapPin,
    title: 'Ünvanı Qeyd Edin',
    description: 'Çatdırılma yerini seçin',
    color: 'bg-blue-500',
  },
  {
    icon: Truck,
    title: 'Çatdırılma',
    description: 'Sürətli çatdırılma',
    color: 'bg-purple-500',
  },
  {
    icon: Smile,
    title: 'Dadın',
    description: 'Təbii dadların həzzini alın',
    color: 'bg-amber-500',
  },
];

interface HowItWorksStripProps {
  onLearnMore?: () => void;
}

export function HowItWorksStrip({ onLearnMore }: HowItWorksStripProps) {
  return (
    <section className="py-12 px-4 bg-gradient-to-br from-emerald-50 to-teal-50">
      <div className="max-w-6xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mb-8"
        >
          <h2 className="text-2xl font-black text-slate-800 mb-2">Necə İşləyir?</h2>
          <p className="text-slate-600">Sadə addımlarla təbii məhsullar evinizə</p>
        </motion.div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-8">
          {steps.map((step, index) => {
            const Icon = step.icon;
            return (
              <motion.div
                key={step.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.1 }}
                className="relative"
              >
                <div className="bg-ui-surface rounded-ui p-6 shadow-lg text-center h-full">
                  <div className={`w-16 h-16 ${step.color} rounded-2xl flex items-center justify-center mx-auto mb-4`}>
                    <Icon className="w-8 h-8 text-white" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-800 mb-2">{step.title}</h3>
                  <p className="text-sm text-slate-600">{step.description}</p>
                </div>

                {/* Arrow Connector */}
                {index < steps.length - 1 && (
                  <div className="hidden md:block absolute top-1/2 -right-3 -translate-y-1/2 z-10">
                    <ArrowRight className="w-6 h-6 text-emerald-400" />
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>

        {onLearnMore && (
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={onLearnMore}
            className="mx-auto block bg-emerald-600 text-white px-8 py-3 rounded-xl font-bold shadow-lg hover:shadow-xl transition-shadow"
          >
            Ətraflı Öyrən
          </motion.button>
        )}
      </div>
    </section>
  );
}

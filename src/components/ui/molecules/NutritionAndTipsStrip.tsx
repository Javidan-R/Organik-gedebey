import { motion } from '@/lib/motion';
import { Apple, Carrot, Heart, Brain, Droplets, Zap } from 'lucide-react';

interface Tip {
  icon: any;
  title: string;
  description: string;
  color: string;
  bgColor: string;
}

const tips: Tip[] = [
  {
    icon: Apple,
    title: 'Vitamin Zənginliyi',
    description: 'Təzə meyvələr gündəlik vitamin ehtiyacınızı ödəyir',
    color: 'text-red-600',
    bgColor: 'bg-red-50',
  },
  {
    icon: Carrot,
    title: 'Antioksidantlar',
    description: 'Tərəvəzlər sağlam həyat tərzi üçün vacibdir',
    color: 'text-orange-600',
    bgColor: 'bg-orange-50',
  },
  {
    icon: Heart,
    title: 'Ürək Sağlamlığı',
    description: 'Təbii məhsullar ürək-damar sistemi üçün faydalıdır',
    color: 'text-rose-600',
    bgColor: 'bg-rose-50',
  },
  {
    icon: Brain,
    title: 'Zehni Fəaliyyət',
    description: 'Qida ilə zehniyyətinizi gücləndirin',
    color: 'text-purple-600',
    bgColor: 'bg-purple-50',
  },
  {
    icon: Droplets,
    title: 'Hidrasiya',
    description: 'Təzə məhsullar su ehtiyacınızı üçün əla mənbədir',
    color: 'text-blue-600',
    bgColor: 'bg-blue-50',
  },
  {
    icon: Zap,
    title: 'Enerji',
    description: 'Təbii enerji mənbəyi ilə gününü başladın',
    color: 'text-amber-600',
    bgColor: 'bg-amber-50',
  },
];

interface NutritionAndTipsStripProps {
  products?: any[];
}

export function NutritionAndTipsStrip({ products }: NutritionAndTipsStripProps) {
  return (
    <section className="py-12 px-4 bg-gradient-to-br from-green-50 to-emerald-50">
      <div className="max-w-6xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mb-8"
        >
          <h2 className="text-2xl font-black text-slate-800 mb-2">Qida Məsləhətləri</h2>
          <p className="text-slate-600">Sağlam həyat üçün vacib məlumatlar</p>
        </motion.div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {tips.map((tip, index) => {
            const Icon = tip.icon;
            return (
              <motion.div
                key={tip.title}
                initial={{ opacity: 0, scale: 0.8 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.05 }}
                whileHover={{ scale: 1.05, y: -5 }}
                className={`${tip.bgColor} rounded-2xl p-5 shadow-lg hover:shadow-xl transition-shadow`}
              >
                <div className={`p-3 rounded-xl bg-white shadow-sm mb-3 ${tip.color}`}>
                  <Icon className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold text-slate-800 mb-2">{tip.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{tip.description}</p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

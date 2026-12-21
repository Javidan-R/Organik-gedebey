import type { LucideIcon } from 'lucide-react';
import { motion } from '@/lib/motion';
import { Truck, ShieldCheck, Leaf, Clock, Award, Headphones } from 'lucide-react';

interface USPItem {
  icon: LucideIcon;
  title: string;
  description: string;
  color: string;
}

const uspItems: USPItem[] = [
  {
    icon: Truck,
    title: 'Sürətli Çatdırılma',
    description: '24 saat ərzində',
    color: 'text-blue-600',
  },
  {
    icon: ShieldCheck,
    title: 'Təmiz Məhsul',
    description: '100% təbii',
    color: 'text-emerald-600',
  },
  {
    icon: Leaf,
    title: 'Ekoloji Cəhətdən',
    description: 'Təmiz kəndlərdən',
    color: 'text-green-600',
  },
  {
    icon: Clock,
    title: 'Daimi Dəstək',
    description: '7/24 xidmət',
    color: 'text-purple-600',
  },
  {
    icon: Award,
    title: 'Keyfiyyət Təminatı',
    description: 'Müştəri məmnuniyyəti',
    color: 'text-amber-600',
  },
  {
    icon: Headphones,
    title: 'Peşəkar Komanda',
    description: 'Hər zaman sizinlə',
    color: 'text-rose-600',
  },
];

export function TrustAndUSPStrip() {
  return (
    <section className="bg-gradient-to-r from-slate-50 to-slate-100 py-8 px-4">
      <div className="max-w-6xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4"
        >
          {uspItems.map((item, index) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, scale: 0.8 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.05 }}
                whileHover={{ scale: 1.05, y: -5 }}
                className="bg-ui-surface rounded-ui p-4 shadow-lg hover:shadow-xl transition-shadow text-center"
              >
                <div className={`p-3 rounded-xl bg-slate-50 mx-auto mb-3 ${item.color}`}>
                  <Icon className="w-6 h-6 mx-auto" />
                </div>
                <h3 className="text-sm font-bold text-slate-800 mb-1">{item.title}</h3>
                <p className="text-xs text-slate-500">{item.description}</p>
              </motion.div>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}

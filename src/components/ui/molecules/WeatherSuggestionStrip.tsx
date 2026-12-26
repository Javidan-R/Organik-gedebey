// src/components/ui/molecules/WeatherSuggestionStrip.tsx
'use client';

import Image from 'next/image';
import { motion } from '@/lib/motion';
import type { LucideIcon } from 'lucide-react';
import { CloudSun, CloudRain, Snowflake, Sun, Thermometer, Droplets, Wind, ArrowRight } from 'lucide-react';
import Link from 'next/link';

export interface WeatherData {
  temperature?: number;
  temp?: number;
  condition?: 'sunny' | 'cloudy' | 'rainy' | 'snowy' | string;
  humidity?: number;
  windSpeed?: number;
  [key: string]: unknown;
}

export interface ProductSuggestion {
  id: string;
  name: string;
  image: string;
  price: number;
  currency?: string;
}

export interface WeatherSuggestionStripProps {
  weather?: WeatherData | null;
  suggestions?: ProductSuggestion[];
  onProductClick?: (product: ProductSuggestion) => void;
}

const weatherConfig: Record<string, { icon: LucideIcon; gradient: string; bgColor: string; message: string }> = {
  sunny: {
    icon: Sun,
    gradient: 'from-amber-400 to-orange-400',
    bgColor: 'bg-amber-50/70 border border-amber-100',
    message: 'Günəşli hava! Təbii sərinləşdirici şirələr və meyvələr tövsiyə olunur.',
  },
  cloudy: {
    icon: CloudSun,
    gradient: 'from-slate-400 to-slate-500',
    bgColor: 'bg-slate-50/70 border border-slate-200',
    message: 'Sərin hava. Təbii dağ çayları və kənd balı əla seçimdir.',
  },
  rainy: {
    icon: CloudRain,
    gradient: 'from-blue-400 to-cyan-500',
    bgColor: 'bg-blue-50/70 border border-blue-100',
    message: 'Yağışlı hava. İsti dağ kəklikotu çayı və qurudulmuş meyvələr.',
  },
  snowy: {
    icon: Snowflake,
    gradient: 'from-blue-300 to-indigo-400',
    bgColor: 'bg-indigo-50/70 border border-indigo-100',
    message: 'Şaxtalı hava. İmmuniteti artıran vitaminli arı məhsulları.',
  },
};

export function WeatherSuggestionStrip({
  weather,
  suggestions = [],
  onProductClick,
}: WeatherSuggestionStripProps) {
  // Əgər weather yoxdursa və ya hələ yüklənməyibsə default dəyərlər
  const conditionKey = (weather?.condition && weatherConfig[weather.condition]) ? weather.condition : 'sunny';
  const config = weatherConfig[conditionKey];
  const Icon = config.icon;
  const currentTemp = weather?.temperature ?? weather?.temp ?? 18;

  return (
    <motion.section
      initial={{ opacity: 0, y: 15 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      className={`${config.bgColor} rounded-3xl p-5 overflow-hidden relative shadow-xs flex flex-col justify-between`}
    >
      <div className="relative z-10">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-12 h-12 rounded-2xl bg-gradient-to-tr ${config.gradient} flex items-center justify-center shadow-md shrink-0`}
            >
              <Icon className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <Thermometer className="w-4 h-4 text-slate-500" />
                <span className="text-xl font-black text-slate-800">{currentTemp}°C</span>
              </div>
              <p className="text-xs text-slate-600 line-clamp-1">{config.message}</p>
            </div>
          </div>

          {/* Rütubət və Külək */}
          <div className="hidden sm:flex items-center gap-3 text-xs text-slate-500 shrink-0">
            {weather?.humidity !== undefined && (
              <div className="flex items-center gap-1 bg-white/70 px-2 py-1 rounded-lg">
                <Droplets className="w-3.5 h-3.5 text-blue-500" />
                <span>{weather.humidity}%</span>
              </div>
            )}
            {weather?.windSpeed !== undefined && (
              <div className="flex items-center gap-1 bg-white/70 px-2 py-1 rounded-lg">
                <Wind className="w-3.5 h-3.5 text-slate-500" />
                <span>{weather.windSpeed} km/h</span>
              </div>
            )}
          </div>
        </div>

        {/* Məhsul tövsiyələri varsa göstərilir */}
        {suggestions.length > 0 && (
          <div className="flex gap-3 overflow-x-auto no-scrollbar pt-2">
            {suggestions.slice(0, 4).map((product) => (
              <div
                key={product.id}
                onClick={() => onProductClick?.(product)}
                className="flex-shrink-0 bg-ui-surface rounded-ui p-2.5 shadow-xs hover:shadow-md transition-all cursor-pointer w-28 border border-ui-line"
              >
                <div className="relative aspect-square rounded-ui-sm overflow-hidden mb-1.5 bg-ui-tint">
                  <Image
                    src={product.image}
                    alt={product.name}
                    fill
                    sizes="112px"
                    className="object-cover"
                  />
                </div>
                <p className="text-[11px] font-bold text-slate-800 truncate">{product.name}</p>
                <p className="text-xs font-black text-emerald-600">
                  {product.price} {product.currency || '₼'}
                </p>
              </div>
            ))}

            <Link
              href="/products"
              className="flex-shrink-0 bg-white/80 rounded-2xl p-2.5 shadow-xs hover:bg-white transition-all w-24 flex flex-col items-center justify-center gap-1 text-center"
            >
              <ArrowRight className="w-5 h-5 text-emerald-600" />
              <span className="text-[11px] font-bold text-slate-700">Hamısı</span>
            </Link>
          </div>
        )}
      </div>
    </motion.section>
  );
}
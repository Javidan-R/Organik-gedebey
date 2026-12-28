'use client';

import { useState, useMemo } from 'react';
import { TrendingUp, TrendingDown, Users, ShoppingCart, Clock, RefreshCw, Calendar, Filter } from 'lucide-react';
import { motion } from '@/lib/motion';

interface CustomerData {
  id: string;
  name: string;
  email: string;
  totalOrders: number;
  totalSpent: number;
  avgOrderValue: number;
  lastOrderDate: string;
  registrationDate: string;
  favoriteCategory: string;
  loyaltyPoints: number;
  status: 'active' | 'inactive' | 'vip';
}

interface AnalyticsMetrics {
  totalCustomers: number;
  activeCustomers: number;
  newCustomersThisMonth: number;
  totalRevenue: number;
  avgOrderValue: number;
  repeatCustomerRate: number;
  customerGrowth: number;
}

const mockCustomers: CustomerData[] = [
  {
    id: '1',
    name: 'Əliyev Əli',
    email: 'ali@example.com',
    totalOrders: 12,
    totalSpent: 450,
    avgOrderValue: 37.5,
    lastOrderDate: '2024-12-20',
    registrationDate: '2024-01-15',
    favoriteCategory: 'Bal',
    loyaltyPoints: 240,
    status: 'vip',
  },
  {
    id: '2',
    name: 'Məmmədova Leyla',
    email: 'leyla@example.com',
    totalOrders: 8,
    totalSpent: 320,
    avgOrderValue: 40,
    lastOrderDate: '2024-12-18',
    registrationDate: '2024-03-20',
    favoriteCategory: 'Pendir',
    loyaltyPoints: 160,
    status: 'active',
  },
  {
    id: '3',
    name: 'Həsənov Qara',
    email: 'qara@example.com',
    totalOrders: 5,
    totalSpent: 185,
    avgOrderValue: 37,
    lastOrderDate: '2024-12-15',
    registrationDate: '2024-06-10',
    favoriteCategory: 'Qaymaq',
    loyaltyPoints: 100,
    status: 'active',
  },
  {
    id: '4',
    name: 'Əlizadə Rəşidova',
    email: 'rasida@example.com',
    totalOrders: 3,
    totalSpent: 120,
    avgOrderValue: 40,
    lastOrderDate: '2024-12-10',
    registrationDate: '2024-08-05',
    favoriteCategory: 'Bal',
    loyaltyPoints: 60,
    status: 'active',
  },
  {
    id: '5',
    name: 'Novruzov İlham',
    email: 'ilham@example.com',
    totalOrders: 15,
    totalSpent: 580,
    avgOrderValue: 38.67,
    lastOrderDate: '2024-12-22',
    registrationDate: '2023-12-01',
    favoriteCategory: 'Yumurta',
    loyaltyPoints: 300,
    status: 'vip',
  },
];

const mockMetrics: AnalyticsMetrics = {
  totalCustomers: 1523,
  activeCustomers: 1124,
  newCustomersThisMonth: 87,
  totalRevenue: 45670,
  avgOrderValue: 38.5,
  repeatCustomerRate: 67,
  customerGrowth: 12.5,
};

function MetricCard({ label, value, change, icon: Icon, trend }: {
  label: string;
  value: string | number;
  change?: number;
  icon: any;
  trend?: 'up' | 'down' | 'neutral';
}) {
  const isPositive = trend === 'up' || (change !== undefined && change > 0);
  const isNegative = trend === 'down' || (change !== undefined && change < 0);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white rounded-xl p-6 shadow-sm border border-gray-100 hover:shadow-md transition-shadow"
    >
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <p className="text-sm text-gray-500 mb-1">{label}</p>
          <h3 className="text-2xl font-bold text-gray-900">{value}</h3>
          {change !== undefined && (
            <div className={`flex items-center gap-1 mt-2 text-sm ${
              isPositive ? 'text-green-600' : isNegative ? 'text-red-600' : 'text-gray-500'
            }`}>
              {isPositive ? <TrendingUp size={14} /> : isNegative ? <TrendingDown size={14} /> : null}
              <span>{Math.abs(change)}%</span>
              <span className="text-gray-400">keçən ay</span>
            </div>
          )}
        </div>
        <div className="p-3 bg-emerald-50 rounded-lg">
          <Icon size={20} className="text-emerald-600" />
        </div>
      </div>
    </motion.div>
  );
}

function CustomerRow({ customer, index }: { customer: CustomerData; index: number }) {
  const statusColors = {
    active: 'bg-green-100 text-green-700',
    inactive: 'bg-gray-100 text-gray-700',
    vip: 'bg-purple-100 text-purple-700',
  };

  return (
    <motion.tr
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.05 }}
      className="border-b border-gray-100 hover:bg-gray-50 transition-colors"
    >
      <td className="py-4 px-4">
        <div>
          <p className="font-medium text-gray-900">{customer.name}</p>
          <p className="text-sm text-gray-500">{customer.email}</p>
        </div>
      </td>
      <td className="py-4 px-4">
        <span className={`px-2 py-1 rounded-full text-xs font-medium ${statusColors[customer.status]}`}>
          {customer.status === 'vip' ? 'VIP' : customer.status === 'active' ? 'Aktiv' : 'Deaktiv'}
        </span>
      </td>
      <td className="py-4 px-4 text-center">{customer.totalOrders}</td>
      <td className="py-4 px-4">
        <p className="font-medium">{customer.totalSpent.toFixed(2)} ₼</p>
        <p className="text-sm text-gray-500">Orta: {customer.avgOrderValue.toFixed(2)} ₼</p>
      </td>
      <td className="py-4 px-4 text-sm text-gray-500">{customer.favoriteCategory}</td>
      <td className="py-4 px-4">
        <p className="font-medium text-amber-600">{customer.loyaltyPoints} xal</p>
      </td>
      <td className="py-4 px-4 text-sm text-gray-500">{customer.lastOrderDate}</td>
      <td className="py-4 px-4">
        <button className="text-emerald-600 hover:text-emerald-700 font-medium text-sm">
          Ətraflı
        </button>
      </td>
    </motion.tr>
  );
}

export function CustomerAnalytics() {
  const [timeRange, setTimeRange] = useState<'7d' | '30d' | '90d' | '1y'>('30d');
  const [sortBy, setSortBy] = useState<'name' | 'orders' | 'spent' | 'points'>('spent');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'vip' | 'inactive'>('all');

  const filteredCustomers = useMemo(() => {
    let filtered = [...mockCustomers];
    
    if (filterStatus !== 'all') {
      filtered = filtered.filter(c => c.status === filterStatus);
    }

    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'name':
          return a.name.localeCompare(b.name);
        case 'orders':
          return b.totalOrders - a.totalOrders;
        case 'spent':
          return b.totalSpent - a.totalSpent;
        case 'points':
          return b.loyaltyPoints - a.loyaltyPoints;
        default:
          return 0;
      }
    });

    return filtered;
  }, [filterStatus, sortBy]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Müştəri Analitikası</h2>
          <p className="text-gray-500 mt-1">Müştəri davranışları və satış statistikası</p>
        </div>
        <div className="flex items-center gap-3">
          <button className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors">
            <Calendar size={16} />
            <select
              value={timeRange}
              onChange={(e) => setTimeRange(e.target.value as any)}
              className="bg-transparent border-none focus:outline-none text-sm"
            >
              <option value="7d">Son 7 gün</option>
              <option value="30d">Son 30 gün</option>
              <option value="90d">Son 90 gün</option>
              <option value="1y">Son 1 il</option>
            </select>
          </button>
          <button className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors">
            <RefreshCw size={16} />
            Yenilə
          </button>
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Ümumi müştərilər"
          value={mockMetrics.totalCustomers}
          change={mockMetrics.customerGrowth}
          icon={Users}
          trend="up"
        />
        <MetricCard
          label="Aktiv müştərilər"
          value={mockMetrics.activeCustomers}
          change={8.2}
          icon={ShoppingCart}
          trend="up"
        />
        <MetricCard
          label="Yeni müştərilər (bu ay)"
          value={mockMetrics.newCustomersThisMonth}
          change={15.3}
          icon={Users}
          trend="up"
        />
        <MetricCard
          label="Təkrar müştəri nisbəti"
          value={`${mockMetrics.repeatCustomerRate}%`}
          change={3.1}
          icon={Clock}
          trend="up"
        />
      </div>

      {/* Customer Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-6 border-b border-gray-100">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">Müştəri siyahısı</h3>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <Filter size={16} className="text-gray-400" />
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value as any)}
                  className="bg-transparent border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="all">Bütün statuslar</option>
                  <option value="active">Aktiv</option>
                  <option value="vip">VIP</option>
                  <option value="inactive">Deaktiv</option>
                </select>
              </div>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-transparent border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="spent">Xərclə görə</option>
                <option value="orders">Sifariş sayına görə</option>
                <option value="points">Loyalty xallarına görə</option>
                <option value="name">Adına görə</option>
              </select>
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="py-3 px-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Müştəri
                </th>
                <th className="py-3 px-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="py-3 px-4 text-center text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Sifarişlər
                </th>
                <th className="py-3 px-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Xərc
                </th>
                <th className="py-3 px-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Favorit kateqoriya
                </th>
                <th className="py-3 px-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Loyalty
                </th>
                <th className="py-3 px-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Son sifariş
                </th>
                <th className="py-3 px-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Əməliyyat
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredCustomers.map((customer, index) => (
                <CustomerRow key={customer.id} customer={customer} index={index} />
              ))}
            </tbody>
          </table>
        </div>
        <div className="p-4 border-t border-gray-100 bg-gray-50">
          <p className="text-sm text-gray-500 text-center">
            Göstərilən {filteredCustomers.length} müştəridən {mockCustomers.length} müştəri
          </p>
        </div>
      </div>
    </div>
  );
}

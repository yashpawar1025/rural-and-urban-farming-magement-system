import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { GlassCard } from '@/components/common/GlassCard';
import { SeasonalHero } from '@/components/common/SeasonalHero';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { getFinancialRecords, createFinancialRecord, updateFinancialRecord, deleteFinancialRecord } from '@/db/api';
import { useRealtime } from '@/hooks/useRealtime';
import { exportFinancialRecordsToCSV } from '@/lib/csvExport';
import type { FinancialRecord } from '@/types/types';
import { toast } from 'sonner';
import { Plus, TrendingUp, TrendingDown, Download, Edit, Trash2 } from 'lucide-react';
import { Bar, Pie } from 'react-chartjs-2';
import { Chart as ChartJS, ArcElement, BarElement, CategoryScale, Legend, LinearScale, Title, Tooltip } from 'chart.js';

ChartJS.register(ArcElement, BarElement, CategoryScale, LinearScale, Title, Tooltip, Legend);

export default function FinancialManagement() {
  const { user } = useAuth();
  const [records, setRecords] = useState<FinancialRecord[]>([]);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    record_type: 'income' as 'income' | 'expense',
    amount: '',
    category: '',
    description: '',
    record_date: new Date().toISOString().split('T')[0],
  });

  const refreshRecords = useCallback(async () => {
    if (!user) return;
    try {
      setRecords(await getFinancialRecords(user.id));
    } catch (error) {
      console.error('Failed to load financial records:', error);
      toast.error('Failed to load financial records');
    }
  }, [user]);

  useEffect(() => {
    refreshRecords();
  }, [refreshRecords]);

  useRealtime({
    table: 'financial_records',
    filter: user ? `owner_id=eq.${user.id}` : undefined,
    onInsert: (record) => setRecords((current) => [record, ...current.filter((item) => item.id !== record.id)]),
    onUpdate: (record) => setRecords((current) => current.map((item) => item.id === record.id ? record : item)),
    onDelete: (record) => setRecords((current) => current.filter((item) => item.id !== record.id)),
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const amount = Number(formData.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('Enter a valid amount greater than zero');
      return;
    }
    if (!formData.category.trim()) {
      toast.error('Enter a transaction category');
      return;
    }

    try {
      if (editingId) {
        await updateFinancialRecord(editingId, { ...formData, amount });
        toast.success('Record updated successfully');
      } else {
        await createFinancialRecord({
          owner_id: user.id,
          ...formData,
          amount,
        });
        toast.success('Record added successfully');
      }
      setOpen(false);
      setEditingId(null);
      setFormData({ record_type: 'income', amount: '', category: '', description: '', record_date: new Date().toISOString().split('T')[0] });
      refreshRecords();
    } catch (error) {
      toast.error('Operation failed');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteFinancialRecord(id);
      toast.success('Record deleted');
      refreshRecords();
    } catch (error) {
      console.error('Failed to delete financial record:', error);
      toast.error('Delete failed');
    }
  };

  const totalIncome = records.filter(r => r.record_type === 'income').reduce((sum, r) => sum + Number(r.amount), 0);
  const totalExpenses = records.filter(r => r.record_type === 'expense').reduce((sum, r) => sum + Number(r.amount), 0);
  const profit = totalIncome - totalExpenses;

  // Category breakdown for expenses
  const expensesByCategory = records
    .filter(r => r.record_type === 'expense')
    .reduce((acc, r) => {
      const cat = r.category || 'Uncategorized';
      acc[cat] = (acc[cat] || 0) + Number(r.amount);
      return acc;
    }, {} as Record<string, number>);

  const categoryChartData = {
    labels: Object.keys(expensesByCategory),
    datasets: [{
      data: Object.values(expensesByCategory),
      backgroundColor: [
        'hsl(var(--chart-1))',
        'hsl(var(--chart-2))',
        'hsl(var(--chart-3))',
        'hsl(var(--chart-4))',
        'hsl(var(--chart-5))',
      ],
    }],
  };

  const handleExport = () => {
    if (records.length === 0) {
      toast.error('No records to export');
      return;
    }
    try {
      exportFinancialRecordsToCSV(records);
      toast.success(`Exported ${records.length} records to CSV`);
    } catch (error) {
      toast.error('Export failed');
    }
  };

  const chartData = useMemo(() => {
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
      return {
        key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
        label: date.toLocaleString(undefined, { month: 'short' }),
      };
    });

    const profitByMonth = months.map(({ key }) => {
      const monthRecords = records.filter((record) => record.record_date.startsWith(key));
      const income = monthRecords
        .filter((record) => record.record_type === 'income')
        .reduce((sum, record) => sum + Number(record.amount), 0);
      const expenses = monthRecords
        .filter((record) => record.record_type === 'expense')
        .reduce((sum, record) => sum + Number(record.amount), 0);
      return income - expenses;
    });

    return {
      labels: months.map((month) => month.label),
      datasets: [{
        label: 'Monthly Net Profit',
        data: profitByMonth,
        backgroundColor: profitByMonth.map((value) => value >= 0 ? 'hsl(142 71% 45%)' : 'hsl(0 72% 51%)'),
        borderRadius: 8,
      }],
    };
  }, [records]);

  return (
    <div className="p-6 space-y-6">
      <SeasonalHero
        pageKey="financialManagement"
        title="Financial Management"
        description="Track income, expenses, and profitability"
      />

      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">Financial Records</h2>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleExport}>
            <Download className="mr-2 h-4 w-4" /> Export CSV
          </Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button onClick={() => setEditingId(null)}><Plus className="mr-2 h-4 w-4" /> Add Record</Button>
            </DialogTrigger>
            <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingId ? 'Edit Financial Record' : 'Add Financial Record'}</DialogTitle>
              <DialogDescription>Income and expense entries automatically update monthly profit and Farm Records.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label>Type</Label>
                <Select value={formData.record_type} onValueChange={(value) => setFormData({ ...formData, record_type: value as 'income' | 'expense' })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="income">Income</SelectItem>
                    <SelectItem value="expense">Expense</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Amount ($)</Label>
                <Input type="number" step="0.01" value={formData.amount} onChange={(e) => setFormData({ ...formData, amount: e.target.value })} required />
              </div>
              <div>
                <Label>Category</Label>
                <Input value={formData.category} onChange={(e) => setFormData({ ...formData, category: e.target.value })} required />
              </div>
              <div>
                <Label>Description</Label>
                <Input value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} />
              </div>
              <div>
                <Label>Date</Label>
                <Input type="date" value={formData.record_date} onChange={(e) => setFormData({ ...formData, record_date: e.target.value })} required />
              </div>
              <Button type="submit" className="w-full">{editingId ? 'Update Record' : 'Add Record'}</Button>
            </form>
          </DialogContent>
        </Dialog>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <GlassCard>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Total Income</p>
              <p className="text-2xl font-bold text-primary">${totalIncome.toFixed(2)}</p>
            </div>
            <TrendingUp className="h-8 w-8 text-primary" />
          </div>
        </GlassCard>
        <GlassCard>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Total Expenses</p>
              <p className="text-2xl font-bold text-destructive">${totalExpenses.toFixed(2)}</p>
            </div>
            <TrendingDown className="h-8 w-8 text-destructive" />
          </div>
        </GlassCard>
        <GlassCard>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Net Profit</p>
              <p className={`text-2xl font-bold ${profit >= 0 ? 'text-primary' : 'text-destructive'}`}>${profit.toFixed(2)}</p>
            </div>
          </div>
        </GlassCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <GlassCard title="Monthly Profit" description="Profit trend over time">
          <Bar data={chartData} options={{ responsive: true, maintainAspectRatio: true }} />
        </GlassCard>

        {Object.keys(expensesByCategory).length > 0 && (
          <GlassCard title="Expense Breakdown" description="Expenses by category">
            <Pie data={categoryChartData} options={{ responsive: true, maintainAspectRatio: true }} />
          </GlassCard>
        )}
      </div>

      <GlassCard title="Recent Transactions" description="Latest financial records">
        <div className="space-y-2">
          {records.slice(0, 10).map((record) => (
            <div key={record.id} className="flex items-center justify-between p-3 bg-accent rounded-lg">
              <div>
                <p className="font-medium">{record.category}</p>
                <p className="text-sm text-muted-foreground">{record.description || 'No description'}</p>
                <p className="text-xs text-muted-foreground">{record.record_date}</p>
              </div>
              <div className="flex items-center gap-3">
                <p className={`font-bold ${record.record_type === 'income' ? 'text-primary' : 'text-destructive'}`}>
                  {record.record_type === 'income' ? '+' : '-'}${Number(record.amount).toFixed(2)}
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditingId(record.id);
                    setFormData({
                      record_type: record.record_type,
                      amount: String(record.amount),
                      category: record.category,
                      description: record.description || '',
                      record_date: record.record_date,
                    });
                    setOpen(true);
                  }}
                >
                  <Edit className="h-4 w-4" />
                </Button>
                <Button size="sm" variant="destructive" onClick={() => handleDelete(record.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </GlassCard>
    </div>
  );
}

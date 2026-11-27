import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { GlassCard } from '@/components/common/GlassCard';
import { SeasonalHero } from '@/components/common/SeasonalHero';
import { useRealtime } from '@/hooks/useRealtime';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { getOrders, createOrder, updateOrder, deleteOrder, getProducts, createProduct } from '@/db/api';
import type { Order, OrderStatus, Product } from '@/types/types';
import { toast } from 'sonner';
import { Package, DollarSign, Plus, Trash2, Download, Search } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function OrdersManagement() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [open, setOpen] = useState(false);
  const [formData, setFormData] = useState({
    buyer_name: '',
    buyer_contact: '',
    product_id: '',
    product_name: '',
    quantity: '',
    unit_price: '',
  });

  const refreshOrders = useCallback(() => {
    if (user) {
      getOrders(user.id).then(setOrders);
      getProducts(user.id).then(setProducts).catch(() => {});
    }
  }, [user]);

  useEffect(() => {
    refreshOrders();
  }, [refreshOrders]);

  // Realtime subscription for orders
  useRealtime({
    table: 'orders',
    filter: user ? `seller_id=eq.${user.id}` : undefined,
    onInsert: (newOrder) => {
      setOrders((prev) => [newOrder, ...prev]);
      toast.success('New order received! (live update)', { duration: 3000 });
    },
    onUpdate: (updatedOrder) => {
      setOrders((prev) => prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o)));
      toast.info('Order updated (live update)', { duration: 2000 });
    },
    onDelete: (deletedOrder) => {
      setOrders((prev) => prev.filter((o) => o.id !== deletedOrder.id));
    },
  });

  const handleStatusChange = async (orderId: string, newStatus: string) => {
    try {
      await updateOrder(orderId, { status: newStatus as OrderStatus });
      toast.success('Order status updated');
      refreshOrders();
    } catch (error) {
      toast.error('Update failed');
    }
  };

  const handlePaymentChange = async (orderId: string, paymentStatus: 'paid' | 'unpaid') => {
    try {
      await updateOrder(orderId, { payment_status: paymentStatus });
      toast.success(paymentStatus === 'paid' ? 'Payment received' : 'Payment marked unpaid');
      refreshOrders();
    } catch (error) {
      toast.error('Payment update failed');
    }
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user) return;
    const quantity = Number(formData.quantity);
    const unitPrice = Number(formData.unit_price);
    if (!formData.buyer_name.trim() || !formData.product_name.trim()) {
      toast.error('Buyer and product are required');
      return;
    }
    if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(unitPrice) || unitPrice <= 0) {
      toast.error('Enter valid quantity and unit price');
      return;
    }
    try {
      let product = products.find((p) => p.name.trim().toLowerCase() === formData.product_name.trim().toLowerCase());
      if (!product) {
        product = await createProduct({
          owner_id: user.id,
          name: formData.product_name.trim(),
          description: null,
          price: unitPrice,
          quantity_available: quantity,
          image_url: null,
        });
      }

      await createOrder({
        product_id: product.id,
        seller_id: user.id,
        buyer_name: formData.buyer_name.trim(),
        buyer_contact: formData.buyer_contact.trim() || null,
        quantity,
        total_amount: quantity * unitPrice,
        status: 'pending',
        payment_status: 'unpaid',
        order_date: new Date().toISOString().split('T')[0],
        product,
      });
      toast.success('Order created');
      setOpen(false);
      setFormData({ buyer_name: '', buyer_contact: '', product_id: '', product_name: '', quantity: '', unit_price: '' });
      refreshOrders();
    } catch (error) {
      console.error('Failed to create order:', error);
      toast.error('Could not create order');
    }
  };

  const handleDelete = async (orderId: string) => {
    try {
      await deleteOrder(orderId);
      toast.success('Order deleted');
      refreshOrders();
    } catch (error) {
      toast.error('Could not delete order');
    }
  };

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      if (statusFilter !== 'all' && order.status !== statusFilter) return false;
      if (paymentFilter !== 'all' && order.payment_status !== paymentFilter) return false;
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        return order.buyer_name.toLowerCase().includes(query) ||
          order.product?.name.toLowerCase().includes(query) ||
          order.id.toLowerCase().includes(query);
      }
      return true;
    });
  }, [orders, statusFilter, paymentFilter, searchTerm]);
  const totalRevenue = orders.filter(o => o.payment_status === 'paid').reduce((sum, o) => sum + Number(o.total_amount), 0);
  const pendingOrders = orders.filter(o => o.status === 'pending').length;

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'bg-yellow-500';
      case 'confirmed': return 'bg-blue-500';
      case 'shipped': return 'bg-purple-500';
      case 'delivered': return 'bg-green-500';
      default: return 'bg-gray-500';
    }
  };

  const handleExport = () => {
    if (!filteredOrders.length) {
      toast.error('No orders to export');
      return;
    }
    const header = ['Order', 'Buyer', 'Contact', 'Product', 'Quantity', 'Total', 'Status', 'Payment', 'Date'];
    const rows = filteredOrders.map((order) => [
      order.id,
      order.buyer_name,
      order.buyer_contact || '',
      order.product?.name || 'Product',
      order.quantity,
      Number(order.total_amount).toFixed(2),
      order.status,
      order.payment_status,
      order.order_date,
    ]);
    const csv = [header, ...rows].map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `orders-${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredOrders.length} orders`);
  };

  return (
    <div className="p-6 space-y-6">
      <SeasonalHero
        pageKey="orders"
        title="Orders & Marketplace"
        description="Manage product orders and sales"
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <GlassCard title="Total Orders" description="All time">
          <p className="text-3xl font-bold text-primary">{orders.length}</p>
        </GlassCard>
        <GlassCard title="Total Revenue" description="Paid orders">
          <p className="text-3xl font-bold text-primary">${totalRevenue.toFixed(2)}</p>
        </GlassCard>
        <GlassCard title="Pending Orders" description="Awaiting confirmation">
          <p className="text-3xl font-bold text-primary">{pendingOrders}</p>
        </GlassCard>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-semibold">Order List</h2>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="w-52 pl-9" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Search orders" />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="confirmed">Confirmed</SelectItem>
              <SelectItem value="shipped">Shipped</SelectItem>
              <SelectItem value="delivered">Delivered</SelectItem>
            </SelectContent>
          </Select>
          <Select value={paymentFilter} onValueChange={setPaymentFilter}>
            <SelectTrigger className="w-40"><SelectValue placeholder="Payment" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Payments</SelectItem>
              <SelectItem value="paid">Paid</SelectItem>
              <SelectItem value="unpaid">Unpaid</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={handleExport}><Download className="mr-2 h-4 w-4" />Export</Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button><Plus className="mr-2 h-4 w-4" />New Order</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create New Order</DialogTitle>
                <DialogDescription>Add a buyer order and set quantity, product, and pricing.</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreate} className="space-y-3">
                <div><Label>Buyer Name</Label><Input value={formData.buyer_name} onChange={(event) => setFormData({ ...formData, buyer_name: event.target.value })} required /></div>
                <div><Label>Buyer Contact</Label><Input value={formData.buyer_contact} onChange={(event) => setFormData({ ...formData, buyer_contact: event.target.value })} /></div>
                <div><Label>Product</Label><Input value={formData.product_name} onChange={(event) => setFormData({ ...formData, product_name: event.target.value })} required /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Quantity</Label><Input type="number" min="1" value={formData.quantity} onChange={(event) => setFormData({ ...formData, quantity: event.target.value })} required /></div>
                  <div><Label>Unit Price ($)</Label><Input type="number" min="0.01" step="0.01" value={formData.unit_price} onChange={(event) => setFormData({ ...formData, unit_price: event.target.value })} required /></div>
                </div>
                <Button type="submit" className="w-full">Create Order</Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="space-y-4">
        {filteredOrders.map((order) => (
          <GlassCard key={order.id}>
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <Package className="h-5 w-5 text-primary" />
                  <h3 className="font-semibold">Order #{order.id.slice(0, 8)}</h3>
                  <Badge className={getStatusColor(order.status)}>{order.status}</Badge>
                  <Badge variant={order.payment_status === 'paid' ? 'default' : 'outline'}>
                    {order.payment_status}
                  </Badge>
                </div>
                <div className="text-sm space-y-1">
                  <p><span className="text-muted-foreground">Buyer:</span> {order.buyer_name}</p>
                  {order.buyer_contact && <p><span className="text-muted-foreground">Contact:</span> {order.buyer_contact}</p>}
                  <p><span className="text-muted-foreground">Product:</span> {order.product?.name || 'Product'}</p>
                  <p><span className="text-muted-foreground">Quantity:</span> {order.quantity}</p>
                  <p className="font-semibold text-primary">
                    <DollarSign className="inline h-4 w-4" />
                    {Number(order.total_amount).toFixed(2)}
                  </p>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <Select value={order.status} onValueChange={(value) => handleStatusChange(order.id, value)}>
                  <SelectTrigger className="w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="confirmed">Confirmed</SelectItem>
                    <SelectItem value="shipped">Shipped</SelectItem>
                    <SelectItem value="delivered">Delivered</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={order.payment_status} onValueChange={(value) => handlePaymentChange(order.id, value as 'paid' | 'unpaid')}>
                  <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unpaid">Unpaid</SelectItem>
                    <SelectItem value="paid">Paid</SelectItem>
                  </SelectContent>
                </Select>
                <Button variant="destructive" size="sm" onClick={() => handleDelete(order.id)}>
                  <Trash2 className="mr-2 h-4 w-4" />Delete
                </Button>
              </div>
            </div>
          </GlassCard>
        ))}
      </div>

      {filteredOrders.length === 0 && (
        <div className="text-center py-12 text-muted-foreground">
          <p>No orders yet. Start selling your products!</p>
        </div>
      )}
    </div>
  );
}
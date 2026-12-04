import React, { useState, useEffect, useMemo } from 'react';
import {
  InventoryItem,
  OutboundOrder,
  OutboundItem,
  WarehouseLocation,
  WarehouseUser,
} from '../../types/warehouse';
import { CameraBarcodeScanner } from '../CameraBarcodeScanner';
import {
  PackageMinus,
  Scan,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Send,
  Navigation,
  Sparkles,
  ClipboardCheck,
  Search,
  Trash2,
  Link2,
  X,
} from 'lucide-react';
import { soundService } from '../../utils/audio';

interface OutboundTabProps {
  inventory: InventoryItem[];
  outboundOrders: OutboundOrder[];
  onSaveOutboundOrders: (orders: OutboundOrder[]) => void;
  onConfirmOutboundDispatch: (order: OutboundOrder) => void;
  onDeleteOutboundOrder: (order: OutboundOrder) => void;
  onLinkItemBarcode?: (sku: string, barcode: string) => void;
  activeWarehouse: WarehouseLocation;
  activeUser: WarehouseUser;
  onOpenTestBarcodes: () => void;
  externalBarcodeToScan?: string | null;
  onClearExternalBarcode?: () => void;
}

export const OutboundTab: React.FC<OutboundTabProps> = ({
  inventory,
  outboundOrders,
  onSaveOutboundOrders,
  onConfirmOutboundDispatch,
  onDeleteOutboundOrder,
  onLinkItemBarcode,
  activeWarehouse,
  activeUser,
  onOpenTestBarcodes,
  externalBarcodeToScan,
  onClearExternalBarcode,
}) => {
  // Select active outbound order (prefer 'picking' status)
  const [activeOrderId, setActiveOrderId] = useState<string>(
    outboundOrders.find((o) => o.status === 'picking')?.id || outboundOrders[0]?.id || ''
  );

  useEffect(() => {
    if (outboundOrders.length === 0) {
      if (activeOrderId !== '') setActiveOrderId('');
      return;
    }
    const exists = outboundOrders.some((o) => o.id === activeOrderId);
    if (!exists) {
      const preferred =
        outboundOrders.find((o) => o.status === 'picking')?.id || outboundOrders[0]?.id || '';
      setActiveOrderId(preferred);
    }
  }, [outboundOrders, activeOrderId]);

  const activeOrder =
    outboundOrders.find((o) => o.id === activeOrderId) ||
    outboundOrders.find((o) => o.status === 'picking') ||
    outboundOrders[0];

  // Scanner & immediate feedback state
  const [showScanner, setShowScanner] = useState(false);
  const [lastScannedItemName, setLastScannedItemName] = useState<string | null>(null);
  const [lastScannedSku, setLastScannedSku] = useState<string | null>(null);
  const [stockWarningMsg, setStockWarningMsg] = useState<string | null>(null);

  // Optional inline catalog linker for unregistered SCAN-* barcodes already added to DO
  const [linkingScanSku, setLinkingScanSku] = useState<string | null>(null);
  const [linkSearchQuery, setLinkSearchQuery] = useState('');

  // Manual catalog search to add item to DO
  const [catalogSearch, setCatalogSearch] = useState('');

  // Inline dispatch, clear items & delete DO confirmation (avoids iframe confirm issues)
  const [confirmingDispatch, setConfirmingDispatch] = useState(false);
  const [confirmingClearItems, setConfirmingClearItems] = useState(false);
  const [confirmingDeleteOrderId, setConfirmingDeleteOrderId] = useState<string | null>(null);

  // New DO modal
  const [isCreatingDO, setIsCreatingDO] = useState(false);
  const [newDoNumber, setNewDoNumber] = useState('');
  const [newDestination, setNewDestination] = useState('');
  const [newCustomer, setNewCustomer] = useState('');
  const [newPurpose, setNewPurpose] = useState<OutboundOrder['purpose']>('Penjualan');
  const [newDriver, setNewDriver] = useState('');
  const [newNotes, setNewNotes] = useState('');

  const matchesBarcode = (a?: string, b?: string): boolean => {
    const sa = (a || '').trim().toLowerCase();
    const sb = (b || '').trim().toLowerCase();
    if (!sa || !sb) return false;
    if (sa === sb) return true;
    // Handle EAN-13 / UPC-A leading zero variations
    if (/^\d+$/.test(sa) && /^\d+$/.test(sb)) {
      const stripA = sa.replace(/^0+/, '');
      const stripB = sb.replace(/^0+/, '');
      return stripA !== '' && stripA === stripB;
    }
    return false;
  };

  const addOrIncrementOrderItem = (
    order: OutboundOrder,
    itemData: { sku: string; barcode: string; name: string; unit: string },
    qtyToAdd = 1
  ) => {
    if (order.status === 'dispatched') return;
    const existingIndex = order.items.findIndex(
      (it) =>
        it.sku.trim().toLowerCase() === itemData.sku.trim().toLowerCase() ||
        matchesBarcode(it.barcode, itemData.barcode)
    );

    const masterInv = inventory.find((m) => m.sku === itemData.sku);
    const currentStock = masterInv ? masterInv.stock[order.warehouse] || 0 : 0;

    let updatedItems: OutboundItem[];
    let nextPickedQty = qtyToAdd;
    let finalSku = itemData.sku;

    if (existingIndex >= 0) {
      const existing = order.items[existingIndex];
      finalSku = existing.sku;
      nextPickedQty = existing.pickedQty + qtyToAdd;
      const updatedItem: OutboundItem = {
        ...existing,
        pickedQty: nextPickedQty,
        requestedQty: Math.max(existing.requestedQty, nextPickedQty),
      };
      // Move recently scanned item to top so it's immediately visible in Daftar Item DO
      updatedItems = [
        updatedItem,
        ...order.items.filter((_, idx) => idx !== existingIndex),
      ];
    } else {
      const newItem: OutboundItem = {
        sku: itemData.sku,
        barcode: itemData.barcode,
        name: itemData.name,
        requestedQty: qtyToAdd,
        pickedQty: qtyToAdd,
        unit: itemData.unit || 'PCS',
      };
      updatedItems = [newItem, ...order.items];
    }

    const updatedOrder: OutboundOrder = {
      ...order,
      items: updatedItems,
      pickerOperator: activeUser.name,
    };

    const updatedOrders = outboundOrders.map((o) =>
      o.id === order.id ? updatedOrder : o
    );
    onSaveOutboundOrders(updatedOrders);

    setLastScannedSku(finalSku);
    setLastScannedItemName(`${itemData.name} (Qty: ${nextPickedQty})`);
    setLinkingScanSku(null);
    setLinkSearchQuery('');

    if (masterInv && currentStock < nextPickedQty) {
      setStockWarningMsg(
        `Stok ${itemData.name} di ${order.warehouse} saat ini ${currentStock} ${itemData.unit} (lebih kecil dari Qty DO ${nextPickedQty}).`
      );
    } else {
      setStockWarningMsg(null);
    }
  };

  // Handle barcode scanned during outbound
  const handleBarcodeDecoded = (code: string) => {
    if (!activeOrder || activeOrder.status === 'dispatched') return;
    const rawTrimmed = code.trim();
    if (!rawTrimmed) return;

    // 1. Check if barcode or SKU matches any item already in DO
    const existingItem = activeOrder.items.find(
      (it) => matchesBarcode(it.barcode, rawTrimmed) || matchesBarcode(it.sku, rawTrimmed)
    );

    if (existingItem) {
      addOrIncrementOrderItem(
        activeOrder,
        {
          sku: existingItem.sku,
          barcode: existingItem.barcode,
          name: existingItem.name,
          unit: existingItem.unit,
        },
        1
      );
      soundService.playScanBeep();
      return;
    }

    // 2. Check master inventory by barcode or SKU
    const master = inventory.find(
      (m) => matchesBarcode(m.barcode, rawTrimmed) || matchesBarcode(m.sku, rawTrimmed)
    );

    if (master) {
      addOrIncrementOrderItem(
        activeOrder,
        {
          sku: master.sku,
          barcode: master.barcode || rawTrimmed,
          name: master.name,
          unit: master.unit,
        },
        1
      );
      soundService.playSuccessChime();
      return;
    }

    // 3. Barcode not linked in catalog yet -> STILL add immediately to Daftar Item DO!
    const scanSku = `SCAN-${rawTrimmed.replace(/\s+/g, '').slice(0, 60)}`;
    addOrIncrementOrderItem(
      activeOrder,
      {
        sku: scanSku,
        barcode: rawTrimmed,
        name: `Item Scan (${rawTrimmed})`,
        unit: 'PCS',
      },
      1
    );
    soundService.playScanBeep();
  };

  useEffect(() => {
    if (externalBarcodeToScan) {
      handleBarcodeDecoded(externalBarcodeToScan);
      if (onClearExternalBarcode) onClearExternalBarcode();
    }
  }, [externalBarcodeToScan]);

  const handleUpdateItemPicked = (sku: string, newQty: number) => {
    if (!activeOrder || activeOrder.status === 'dispatched') return;
    const validQty = Math.max(0, newQty);
    const updatedItems = activeOrder.items.map((it) =>
      it.sku === sku
        ? {
            ...it,
            pickedQty: validQty,
            requestedQty: Math.max(it.requestedQty, validQty),
          }
        : it
    );
    const updatedOrder = { ...activeOrder, items: updatedItems };
    const updatedOrders = outboundOrders.map((o) =>
      o.id === activeOrder.id ? updatedOrder : o
    );
    onSaveOutboundOrders(updatedOrders);

    const masterInv = inventory.find((m) => m.sku === sku);
    if (masterInv) {
      const currentStock = masterInv.stock[activeOrder.warehouse] || 0;
      if (currentStock < validQty) {
        setStockWarningMsg(
          `Stok ${masterInv.name} di ${activeOrder.warehouse} saat ini ${currentStock} ${masterInv.unit} (lebih kecil dari Qty DO ${validQty}).`
        );
      } else {
        setStockWarningMsg(null);
      }
    }
  };

  const handleRemoveOrderItem = (sku: string) => {
    if (!activeOrder || activeOrder.status === 'dispatched') return;
    const updatedItems = activeOrder.items.filter((it) => it.sku !== sku);
    const updatedOrder = { ...activeOrder, items: updatedItems };
    const updatedOrders = outboundOrders.map((o) =>
      o.id === activeOrder.id ? updatedOrder : o
    );
    onSaveOutboundOrders(updatedOrders);
    if (lastScannedSku === sku) {
      setLastScannedSku(null);
      setLastScannedItemName(null);
    }
  };

  const handleClearAllOrderItems = () => {
    if (!activeOrder || activeOrder.status === 'dispatched') return;
    const updatedOrder: OutboundOrder = { ...activeOrder, items: [] };
    const updatedOrders = outboundOrders.map((o) =>
      o.id === activeOrder.id ? updatedOrder : o
    );
    onSaveOutboundOrders(updatedOrders);
    setLastScannedSku(null);
    setLastScannedItemName(null);
    setLinkingScanSku(null);
    setStockWarningMsg(null);
    setConfirmingClearItems(false);
    setConfirmingDispatch(false);
  };

  const handleReplaceScanItemWithCatalog = (scanSku: string, catalogItem: InventoryItem) => {
    if (!activeOrder || activeOrder.status === 'dispatched') return;
    const scanLine = activeOrder.items.find((it) => it.sku === scanSku);
    if (!scanLine) return;

    if (onLinkItemBarcode && scanLine.barcode) {
      onLinkItemBarcode(catalogItem.sku, scanLine.barcode);
    }

    const existingCatalogIdx = activeOrder.items.findIndex((it) => it.sku === catalogItem.sku);
    let updatedItems: OutboundItem[];
    let resultingQty = scanLine.pickedQty;

    if (existingCatalogIdx >= 0) {
      const existing = activeOrder.items[existingCatalogIdx];
      resultingQty = existing.pickedQty + scanLine.pickedQty;
      updatedItems = activeOrder.items
        .filter((it) => it.sku !== scanSku)
        .map((it) =>
          it.sku === catalogItem.sku
            ? {
                ...it,
                barcode: scanLine.barcode || it.barcode,
                pickedQty: resultingQty,
                requestedQty: Math.max(it.requestedQty, resultingQty),
              }
            : it
        );
    } else {
      updatedItems = activeOrder.items.map((it) =>
        it.sku === scanSku
          ? {
              ...it,
              sku: catalogItem.sku,
              name: catalogItem.name,
              unit: catalogItem.unit || 'PCS',
            }
          : it
      );
    }

    const updatedOrder: OutboundOrder = {
      ...activeOrder,
      items: updatedItems,
      pickerOperator: activeUser.name,
    };
    onSaveOutboundOrders(
      outboundOrders.map((o) => (o.id === activeOrder.id ? updatedOrder : o))
    );

    setLastScannedSku(catalogItem.sku);
    setLastScannedItemName(`${catalogItem.name} (Qty: ${resultingQty})`);
    setLinkingScanSku(null);
    setLinkSearchQuery('');

    const currentStock = catalogItem.stock[activeOrder.warehouse] || 0;
    if (currentStock < resultingQty) {
      setStockWarningMsg(
        `Stok ${catalogItem.name} di ${activeOrder.warehouse} saat ini ${currentStock} ${catalogItem.unit} (lebih kecil dari Qty DO ${resultingQty}).`
      );
    } else {
      setStockWarningMsg(null);
    }
    soundService.playSuccessChime();
  };

  const handleFinalizeDispatch = () => {
    if (!activeOrder || activeOrder.status === 'dispatched') return;
    setConfirmingDispatch(false);
    onConfirmOutboundDispatch(activeOrder);
    soundService.playSuccessChime();
  };

  const handleCreateNewDO = (e: React.FormEvent) => {
    e.preventDefault();
    const doNum =
      newDoNumber.trim() ||
      `DO-${new Date().getFullYear()}-${Math.floor(Math.random() * 9000 + 1000)}`;
    const newOrder: OutboundOrder = {
      id: 'outbound-' + Date.now(),
      doNumber: doNum,
      destination: newDestination.trim() || newCustomer.trim() || 'Cabang Distribusi',
      customerName: newCustomer.trim() || newDestination.trim() || 'Pelanggan / Penerima Umum',
      orderDate: new Date().toISOString().slice(0, 10),
      warehouse: activeWarehouse,
      status: 'picking',
      purpose: newPurpose,
      driverName: newDriver.trim() || 'Driver Internal',
      pickerOperator: activeUser.name,
      notes: newNotes.trim() || 'Pengeluaran barang standar',
      items: [],
    };

    onSaveOutboundOrders([newOrder, ...outboundOrders]);
    setActiveOrderId(newOrder.id);
    setIsCreatingDO(false);
    setNewDoNumber('');
    setNewDestination('');
    setNewCustomer('');
    setNewDriver('');
    setNewNotes('');
    setLastScannedSku(null);
    setLastScannedItemName(null);
    setLinkingScanSku(null);
    setConfirmingClearItems(false);
    setConfirmingDispatch(false);
    setConfirmingDeleteOrderId(null);
    setShowScanner(true);
    soundService.playSuccessChime();
  };

  const handleConfirmDeleteActiveOrder = () => {
    if (!activeOrder || activeOrder.status === 'dispatched') return;
    onDeleteOutboundOrder(activeOrder);
    setConfirmingDeleteOrderId(null);
    setConfirmingClearItems(false);
    setConfirmingDispatch(false);
    setLastScannedSku(null);
    setLastScannedItemName(null);
    setLinkingScanSku(null);
    setStockWarningMsg(null);
    soundService.playSuccessChime();
  };

  const catalogSearchResults = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return [];
    return inventory
      .filter(
        (it) =>
          it.sku.toLowerCase().includes(q) ||
          it.name.toLowerCase().includes(q) ||
          it.barcode.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [inventory, catalogSearch]);

  const linkSearchResults = useMemo(() => {
    const q = linkSearchQuery.trim().toLowerCase();
    if (!q) return inventory.slice(0, 6);
    return inventory
      .filter(
        (it) =>
          it.sku.toLowerCase().includes(q) ||
          it.name.toLowerCase().includes(q) ||
          it.barcode.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [inventory, linkSearchQuery]);

  const lastScannedItemObj = useMemo(() => {
    if (!activeOrder || !lastScannedSku) return null;
    return activeOrder.items.find((it) => it.sku === lastScannedSku) || null;
  }, [activeOrder, lastScannedSku]);

  // Metrics
  const totalRequested = activeOrder?.items.reduce((sum, it) => sum + it.requestedQty, 0) || 0;
  const totalPicked = activeOrder?.items.reduce((sum, it) => sum + it.pickedQty, 0) || 0;

  return (
    <div className="space-y-4 px-1 py-1 font-sans select-none pb-12">
      {/* Sub Fitur 1: Barang Keluar Header & Dokumen DO */}
      <section className="bg-white border border-zinc-200/90 rounded-3xl p-4 sm:p-5 shadow-sm">
        <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-zinc-100">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 bg-red-50 text-red-600 rounded-xl border border-red-200 shrink-0">
              <PackageMinus className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs font-black text-zinc-950 uppercase tracking-wider truncate">
                DO (Delivery Order) - Barang Keluar
              </h2>
              <p className="text-[11px] text-zinc-500 truncate">
                Pengiriman, Transfer Cabang & Retur (Delivery Order)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsCreatingDO(!isCreatingDO)}
            className="text-[11px] font-extrabold bg-[#C6F232] hover:bg-[#B8E62B] text-zinc-950 px-3 py-1.5 rounded-xl flex items-center gap-1 cursor-pointer transition-colors shadow-xs shrink-0"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" /> Buat DO Baru
          </button>
        </div>

        {/* Modal Buat DO Baru */}
        {isCreatingDO && (
          <form
            onSubmit={handleCreateNewDO}
            className="p-3.5 mb-3 bg-[#F4F5F7] border border-red-300 rounded-2xl space-y-2.5 animate-in fade-in"
          >
            <div className="text-xs font-extrabold text-red-700">
              Buat Dokumen Delivery Order (DO) Baru
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-bold text-zinc-700 block mb-1">Nomor DO</label>
                <input
                  type="text"
                  value={newDoNumber}
                  onChange={(e) => setNewDoNumber(e.target.value)}
                  placeholder="DO-2026-0910"
                  className="w-full bg-white border border-zinc-200 rounded-xl px-3 py-2 text-xs font-semibold text-zinc-900 focus:outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-zinc-700 block mb-1">
                  Tujuan Pengiriman
                </label>
                <input
                  type="text"
                  value={newDestination}
                  onChange={(e) => setNewDestination(e.target.value)}
                  placeholder="Opsional: Kota / Alamat / Cabang"
                  className="w-full bg-white border border-zinc-200 rounded-xl px-3 py-2 text-xs font-semibold text-zinc-900 focus:outline-none focus:border-zinc-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-bold text-zinc-700 block mb-1">
                  Tujuan / Keperluan
                </label>
                <select
                  value={newPurpose}
                  onChange={(e) => setNewPurpose(e.target.value as OutboundOrder['purpose'])}
                  className="w-full bg-white border border-zinc-200 rounded-xl px-2.5 py-2 text-xs font-semibold text-zinc-900 focus:outline-none focus:border-zinc-900"
                >
                  <option value="Penjualan">Penjualan Pelanggan</option>
                  <option value="Transfer Cabang">Transfer Antar Cabang</option>
                  <option value="Retur Supplier">Retur ke Supplier</option>
                  <option value="Pemakaian Internal">Pemakaian Internal</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-zinc-700 block mb-1">
                  Nama Penerima / Customer
                </label>
                <input
                  type="text"
                  value={newCustomer}
                  onChange={(e) => setNewCustomer(e.target.value)}
                  placeholder="PT Maju Sentosa Bersama"
                  required
                  className="w-full bg-white border border-zinc-200 rounded-xl px-3 py-2 text-xs font-semibold text-zinc-900 focus:outline-none focus:border-zinc-900"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold text-zinc-700 block mb-1">
                Nama Driver / Ekspedisi
              </label>
              <input
                type="text"
                value={newDriver}
                onChange={(e) => setNewDriver(e.target.value)}
                placeholder="J&T Cargo / Pak Dedi"
                className="w-full bg-white border border-zinc-200 rounded-xl px-3 py-2 text-xs font-semibold text-zinc-900 focus:outline-none focus:border-zinc-900"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsCreatingDO(false)}
                className="px-3 py-1.5 text-xs font-bold text-zinc-600 hover:text-zinc-900 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 bg-[#18181B] hover:bg-zinc-800 text-[#C6F232] text-xs font-bold rounded-xl cursor-pointer"
              >
                Simpan & Mulai Picking
              </button>
            </div>
          </form>
        )}

        {/* DO Selector Tabs */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 mb-3 scrollbar-none">
          {outboundOrders.map((order) => (
            <button
              key={order.id}
              type="button"
              onClick={() => {
                setActiveOrderId(order.id);
                setLastScannedSku(null);
                setLastScannedItemName(null);
                setLinkingScanSku(null);
                setStockWarningMsg(null);
                setConfirmingClearItems(false);
                setConfirmingDispatch(false);
                setConfirmingDeleteOrderId(null);
              }}
              className={`px-3 py-2 rounded-2xl text-left border shrink-0 transition-all cursor-pointer ${
                activeOrder?.id === order.id
                  ? 'bg-[#18181B] border-zinc-900 text-white shadow-sm'
                  : 'bg-[#F4F5F7] border-zinc-200 text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`font-mono text-[11px] font-bold ${
                    activeOrder?.id === order.id ? 'text-[#C6F232]' : 'text-red-600'
                  }`}
                >
                  {order.doNumber}
                </span>
                <span
                  className={`text-[9px] px-1.5 py-0.5 rounded-full font-mono font-bold ${
                    order.status === 'dispatched'
                      ? activeOrder?.id === order.id
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-emerald-100 text-emerald-700'
                      : activeOrder?.id === order.id
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-amber-100 text-amber-700'
                  }`}
                >
                  {order.status === 'dispatched' ? 'TERKIRIM' : 'PICKING'}
                </span>
              </div>
              <div
                className={`text-[11px] truncate max-w-[140px] mt-0.5 ${
                  activeOrder?.id === order.id ? 'text-zinc-300' : 'text-zinc-500'
                }`}
              >
                {order.customerName || order.destination}
              </div>
            </button>
          ))}
        </div>

        {/* Active DO Details Card */}
        {activeOrder ? (
          <div className="bg-[#F4F5F7] border border-zinc-200/80 rounded-2xl p-3.5 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-xs font-extrabold text-zinc-950 flex items-center gap-1.5">
                  <Navigation className="w-3.5 h-3.5 text-red-600" /> {activeOrder.destination}
                </h3>
                <p className="text-[11px] text-zinc-600 mt-0.5">
                  Penerima:{' '}
                  <span className="text-zinc-900 font-bold">{activeOrder.customerName}</span> ·
                  Tujuan:{' '}
                  <span className="text-amber-700 font-mono font-bold">{activeOrder.purpose}</span>
                </p>
                <p className="text-[11px] text-zinc-600">
                  Driver / Ekspedisi:{' '}
                  <span className="text-zinc-900 font-semibold">{activeOrder.driverName}</span> ·{' '}
                  Picker:{' '}
                  <span className="text-zinc-900 font-semibold">{activeOrder.pickerOperator}</span>
                </p>
                {activeOrder.notes && (
                  <p className="text-[11px] text-zinc-500 italic mt-1">
                    Catatan: &ldquo;{activeOrder.notes}&rdquo;
                  </p>
                )}
              </div>

              <div className="text-right shrink-0">
                <div className="text-xs font-mono font-black text-zinc-950">
                  <span className="text-red-600">{totalPicked}</span> / {totalRequested} Unit
                </div>
                <span className="text-[10px] text-zinc-500 font-semibold">Barang Dipacking</span>
              </div>
            </div>

            <div className="w-full bg-zinc-200 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-red-500 h-1.5 rounded-full transition-all duration-300"
                style={{
                  width: `${totalRequested > 0 ? Math.min(100, (totalPicked / totalRequested) * 100) : 0}%`,
                }}
              />
            </div>

            {/* Delete non-dispatched DO action */}
            {activeOrder.status !== 'dispatched' && (
              <div className="pt-1.5 border-t border-zinc-200/70 flex items-center justify-between gap-2 flex-wrap">
                {confirmingDeleteOrderId === activeOrder.id ? (
                  <div className="w-full flex items-center justify-between gap-2 bg-red-50 border border-red-200 rounded-xl px-2.5 py-2 animate-in fade-in">
                    <span className="text-[11px] font-bold text-red-700">
                      Hapus dokumen DO <span className="font-mono">{activeOrder.doNumber}</span> dari daftar?
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmingDeleteOrderId(null)}
                        className="px-2.5 py-1 text-[11px] font-bold text-zinc-700 bg-white border border-zinc-200 hover:bg-zinc-100 rounded-lg cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmDeleteActiveOrder}
                        className="px-2.5 py-1 text-[11px] font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
                      >
                        Ya, Hapus
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <span className="text-[10px] text-zinc-500">
                      Dokumen DO berstatus <strong className="text-amber-700">PICKING</strong> dapat dihapus jika batal.
                    </span>
                    <button
                      type="button"
                      onClick={() => setConfirmingDeleteOrderId(activeOrder.id)}
                      className="text-[11px] font-bold text-red-600 hover:text-red-700 bg-white hover:bg-red-50 border border-red-200 px-2.5 py-1 rounded-xl flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                    >
                      <Trash2 className="w-3 h-3" /> Hapus DO
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        ) : (
          !isCreatingDO && (
            <div className="text-xs text-zinc-500 py-4 text-center bg-[#F4F5F7] border border-zinc-200/80 rounded-2xl">
              Belum ada dokumen Delivery Order (DO). Klik tombol &ldquo;Buat DO Baru&rdquo; untuk memulai.
            </div>
          )
        )}
      </section>

      {/* Sub Fitur 2: Scan Barang Keluar */}
      {activeOrder && (
        <section className="bg-white border border-zinc-200/90 rounded-3xl p-4 sm:p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-100 flex-wrap">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-[#18181B] text-[#C6F232] rounded-xl">
                <Scan className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-black text-zinc-950 uppercase tracking-wider">
                  Scan Barang Keluar (Picking)
                </h3>
                <p className="text-[11px] text-zinc-500">
                  Scan barcode item untuk langsung tampil &amp; atur Qty keluar
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenTestBarcodes}
                className="text-[11px] font-bold bg-[#F4F5F7] hover:bg-zinc-200 text-zinc-800 px-2.5 py-1.5 rounded-xl border border-zinc-200 flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3 h-3 text-amber-500" /> Lembar Barcode
              </button>

              <button
                type="button"
                onClick={() => setShowScanner(!showScanner)}
                className="text-[11px] font-bold bg-[#18181B] hover:bg-zinc-800 text-[#C6F232] px-3 py-1.5 rounded-xl cursor-pointer transition-colors"
              >
                {showScanner ? 'Tutup Kamera' : 'Buka Kamera'}
              </button>
            </div>
          </div>

          {showScanner && (
            <CameraBarcodeScanner
              isScanning={showScanner}
              onScan={handleBarcodeDecoded}
              onClose={() => setShowScanner(false)}
              onOpenTestBarcodes={onOpenTestBarcodes}
            />
          )}

          {/* IMMEDIATE INTERACTIVE SCANNED ITEM CARD (Appears right below scanner so Qty can be added immediately!) */}
          {lastScannedItemObj && (
            <div className="p-3.5 bg-zinc-950 text-white border-2 border-[#C6F232] rounded-2xl shadow-md space-y-2.5 animate-in fade-in">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <CheckCircle2 className="w-4 h-4 text-[#C6F232] shrink-0" />
                    <span className="text-[10px] font-mono font-black uppercase text-[#C6F232]">
                      Masuk ke Daftar DO — Atur Qty Keluar
                    </span>
                    <span className="font-mono text-[10px] bg-zinc-800 text-zinc-200 px-2 py-0.5 rounded-md">
                      {lastScannedItemObj.sku}
                    </span>
                  </div>
                  <h4 className="text-xs font-extrabold text-white mt-1">
                    {lastScannedItemObj.name}
                  </h4>
                  <p className="text-[11px] font-mono text-zinc-400">
                    Barcode: {lastScannedItemObj.barcode}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setLastScannedSku(null);
                    setLastScannedItemName(null);
                    setLinkingScanSku(null);
                  }}
                  className="p-1 text-zinc-400 hover:text-white rounded-lg cursor-pointer"
                  title="Tutup kartu sorotan"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-800 flex-wrap">
                <div className="text-[11px] font-mono text-zinc-300">
                  {lastScannedItemObj.sku.startsWith('SCAN-') ? (
                    <button
                      type="button"
                      onClick={() =>
                        setLinkingScanSku(
                          linkingScanSku === lastScannedItemObj.sku ? null : lastScannedItemObj.sku
                        )
                      }
                      className="text-[11px] font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-400/50 px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer"
                    >
                      <Link2 className="w-3 h-3" />
                      {linkingScanSku === lastScannedItemObj.sku
                        ? 'Tutup Pilihan Katalog'
                        : 'Hubungkan ke Produk Katalog'}
                    </button>
                  ) : (
                    <>
                      Stok {activeOrder.warehouse}:{' '}
                      <strong className="text-[#C6F232]">
                        {inventory.find((m) => m.sku === lastScannedItemObj.sku)?.stock[
                          activeOrder.warehouse
                        ] || 0}{' '}
                        {lastScannedItemObj.unit}
                      </strong>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-zinc-300">Qty Keluar:</span>
                  <div className="flex items-center bg-zinc-900 border border-zinc-700 rounded-xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateItemPicked(
                          lastScannedItemObj.sku,
                          lastScannedItemObj.pickedQty - 1
                        )
                      }
                      className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-white text-sm font-black cursor-pointer"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min="0"
                      value={lastScannedItemObj.pickedQty}
                      onChange={(e) =>
                        handleUpdateItemPicked(
                          lastScannedItemObj.sku,
                          parseInt(e.target.value) || 0
                        )
                      }
                      className="w-14 bg-zinc-950 text-center py-1.5 text-sm font-black text-[#C6F232] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateItemPicked(
                          lastScannedItemObj.sku,
                          lastScannedItemObj.pickedQty + 1
                        )
                      }
                      className="px-3 py-1.5 bg-[#C6F232] hover:bg-[#B8E62B] text-zinc-950 text-sm font-black cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* INLINE STOCK WARNING BANNER */}
          {stockWarningMsg && (
            <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-2xl text-xs text-amber-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
              <span>{stockWarningMsg}</span>
            </div>
          )}

          {/* OPTIONAL CATALOG LINKER FOR SCAN-* ITEM ALREADY IN DO */}
          {linkingScanSku && (
            <div className="p-3.5 bg-amber-50 border-2 border-amber-400 rounded-2xl space-y-2.5 animate-in fade-in">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-black text-amber-900">
                    <Link2 className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Hubungkan Item Scan ke Produk Katalog</span>
                  </div>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    Pilih produk di bawah agar stok gudang terpotong otomatis saat DO dikonfirmasi:
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLinkingScanSku(null)}
                  className="p-1 text-amber-700 hover:text-amber-950 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={linkSearchQuery}
                  onChange={(e) => setLinkSearchQuery(e.target.value)}
                  placeholder="Cari nama barang / SKU untuk dihubungkan..."
                  className="w-full bg-white border border-amber-300 rounded-xl pl-8 pr-3 py-2 text-xs font-semibold text-zinc-900 focus:outline-none focus:border-zinc-900"
                />
              </div>

              <div className="max-h-40 overflow-y-auto space-y-1 bg-white border border-amber-200 rounded-xl p-1.5">
                {linkSearchResults.map((inv) => (
                  <button
                    key={inv.sku}
                    type="button"
                    onClick={() => handleReplaceScanItemWithCatalog(linkingScanSku, inv)}
                    className="w-full text-left p-2 hover:bg-[#F4F5F7] rounded-lg flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] font-bold bg-[#C6F232] text-zinc-950 px-1.5 py-0.5 rounded">
                          {inv.sku}
                        </span>
                        <span className="text-xs font-bold text-zinc-900 truncate">{inv.name}</span>
                      </div>
                      <span className="text-[10px] text-zinc-500 font-mono">
                        Stok {activeOrder.warehouse}: {inv.stock[activeOrder.warehouse] || 0}{' '}
                        {inv.unit}
                      </span>
                    </div>
                    <span className="text-[10px] font-bold bg-[#18181B] text-[#C6F232] px-2 py-1 rounded-lg flex items-center gap-1 shrink-0">
                      <Link2 className="w-3 h-3" /> Pilih Produk
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {lastScannedItemName && !lastScannedItemObj && (
            <div className="p-2.5 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-red-600" />
              <span>
                Hasil Scan Terakhir: <strong>{lastScannedItemName}</strong>
              </span>
            </div>
          )}

          {/* Manual Quick Catalog Search to Add Products to DO */}
          <div className="pt-1 space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Cari & tambah produk ke DO (ketik SKU / Nama / Barcode)..."
                className="w-full bg-[#F4F5F7] border border-zinc-200 focus:border-zinc-900 rounded-xl pl-8 pr-8 py-2 text-xs font-semibold text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
              />
              {catalogSearch && (
                <button
                  type="button"
                  onClick={() => setCatalogSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 text-xs cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>

            {catalogSearchResults.length > 0 && (
              <div className="max-h-44 overflow-y-auto bg-white border border-zinc-200 rounded-2xl p-1.5 space-y-1 shadow-sm">
                {catalogSearchResults.map((inv) => (
                  <button
                    key={inv.sku}
                    type="button"
                    onClick={() => {
                      addOrIncrementOrderItem(
                        activeOrder,
                        {
                          sku: inv.sku,
                          barcode: inv.barcode,
                          name: inv.name,
                          unit: inv.unit,
                        },
                        1
                      );
                      setCatalogSearch('');
                      soundService.playScanBeep();
                    }}
                    className="w-full text-left p-2 hover:bg-[#F4F5F7] rounded-xl flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] font-bold bg-[#C6F232] text-zinc-950 px-1.5 py-0.5 rounded">
                          {inv.sku}
                        </span>
                        <span className="text-xs font-bold text-zinc-900 truncate">{inv.name}</span>
                      </div>
                      <span className="text-[10px] text-zinc-500 font-mono">
                        Stok {activeOrder.warehouse}: {inv.stock[activeOrder.warehouse] || 0}{' '}
                        {inv.unit}
                      </span>
                    </div>
                    <span className="text-[11px] font-extrabold bg-[#18181B] text-[#C6F232] px-2.5 py-1 rounded-lg shrink-0">
                      + Tambah
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* List Item Picking & Verification */}
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h4 className="text-xs font-black text-zinc-950 uppercase tracking-wider flex items-center gap-1.5">
                <ClipboardCheck className="w-3.5 h-3.5 text-zinc-500" /> Daftar Item DO &amp; Saldo
                Gudang ({activeOrder.items.length})
              </h4>

              {activeOrder.items.length > 0 && activeOrder.status !== 'dispatched' && (
                confirmingClearItems ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmingClearItems(false)}
                      className="text-[10px] font-bold px-2 py-1 rounded-lg bg-zinc-200 hover:bg-zinc-300 text-zinc-800 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleClearAllOrderItems}
                      className="text-[10px] font-extrabold px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white cursor-pointer"
                    >
                      Ya, Kosongkan
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingClearItems(true)}
                    className="text-[11px] font-bold text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 px-2.5 py-1 rounded-xl flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3 h-3" /> Kosongkan Daftar
                  </button>
                )
              )}
            </div>

            {activeOrder.items.length === 0 ? (
              <div className="p-4 bg-[#F4F5F7] border border-dashed border-zinc-300 rounded-2xl text-center text-xs text-zinc-500">
                Daftar Item DO kosong. Scan barcode barang untuk memasukkannya ke daftar DO ini.
              </div>
            ) : (
              <div className="space-y-2">
                {activeOrder.items.map((item) => {
                  const master = inventory.find((m) => m.sku === item.sku);
                  const currentPhysicalStock = master
                    ? master.stock[activeOrder.warehouse] || 0
                    : 0;
                  const isComplete = item.pickedQty >= item.requestedQty && item.pickedQty > 0;
                  const isRecentlyScanned = lastScannedSku === item.sku;

                  return (
                    <div
                      key={item.sku}
                      className={`p-3 rounded-2xl flex flex-col gap-2 border transition-all ${
                        isRecentlyScanned
                          ? 'bg-lime-50/70 border-[#C6F232] shadow-xs'
                          : 'bg-[#F4F5F7] border-zinc-200/80'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-[11px] font-bold text-zinc-950 bg-[#C6F232] px-2 py-0.5 rounded-lg">
                              {item.sku}
                            </span>
                            <span className="text-xs font-bold text-zinc-950">{item.name}</span>
                          </div>
                          <p className="text-[11px] text-zinc-500 mt-1 font-mono">
                            Barcode: {item.barcode} · Saldo Stok Fisik:{' '}
                            <span
                              className={
                                currentPhysicalStock > 0
                                  ? 'text-emerald-700 font-bold'
                                  : 'text-red-600 font-bold'
                              }
                            >
                              {currentPhysicalStock} {item.unit}
                            </span>
                          </p>
                          {item.sku.startsWith('SCAN-') && (
                            <button
                              type="button"
                              onClick={() =>
                                setLinkingScanSku(linkingScanSku === item.sku ? null : item.sku)
                              }
                              className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 px-2 py-0.5 rounded-lg cursor-pointer"
                            >
                              <Link2 className="w-3 h-3" />
                              Hubungkan ke Katalog (agar stok terpotong)
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                              isComplete
                                ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                                : item.pickedQty > 0
                                ? 'bg-amber-100 text-amber-700 border border-amber-200'
                                : 'bg-zinc-200 text-zinc-600'
                            }`}
                          >
                            {isComplete ? '✓ SIAP' : `${item.pickedQty}/${item.requestedQty}`}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveOrderItem(item.sku)}
                            className="p-1 text-zinc-400 hover:text-red-600 rounded-lg cursor-pointer"
                            title="Hapus item dari DO"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-zinc-200/70">
                        <div className="text-xs text-zinc-600 font-mono">
                          Target DO: <strong className="text-zinc-950">{item.requestedQty}</strong>{' '}
                          {item.unit}
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold text-zinc-600">Diambil:</span>
                          <div className="flex items-center bg-white border border-zinc-200 rounded-xl overflow-hidden">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateItemPicked(item.sku, item.pickedQty - 1)
                              }
                              className="px-2.5 py-1 bg-zinc-100 text-zinc-900 hover:bg-zinc-200 text-xs font-black cursor-pointer"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              min="0"
                              value={item.pickedQty}
                              onChange={(e) =>
                                handleUpdateItemPicked(
                                  item.sku,
                                  parseInt(e.target.value) || 0
                                )
                              }
                              className="w-12 bg-white text-center py-1 text-xs font-extrabold text-red-600 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateItemPicked(item.sku, item.pickedQty + 1)
                              }
                              className="px-2.5 py-1 bg-zinc-100 text-zinc-900 hover:bg-zinc-200 text-xs font-black cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Tombol Konfirmasi Selesai Pengeluaran */}
            <div className="pt-2">
              {activeOrder.status === 'dispatched' ? (
                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      DO {activeOrder.doNumber} sudah dikonfirmasi &amp; terkirim.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsCreatingDO(true)}
                    className="text-[11px] font-extrabold bg-[#18181B] text-[#C6F232] px-3 py-1.5 rounded-xl shrink-0 cursor-pointer"
                  >
                    + Buat DO Baru
                  </button>
                </div>
              ) : confirmingDispatch ? (
                <div className="p-3 bg-zinc-950 text-white rounded-2xl space-y-2.5">
                  <p className="text-xs font-semibold text-zinc-200">
                    Konfirmasi pengeluaran barang untuk{' '}
                    <strong className="text-[#C6F232]">{activeOrder.doNumber}</strong>? Saldo stok{' '}
                    <strong>{activeOrder.warehouse}</strong> akan dipotong dan dicatat ke Kartu Stok.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmingDispatch(false)}
                      className="flex-1 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold rounded-xl cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleFinalizeDispatch}
                      className="flex-2 py-2 bg-[#C6F232] hover:bg-[#B8E62B] text-zinc-950 text-xs font-extrabold rounded-xl cursor-pointer"
                    >
                      Ya, Potong Stok &amp; Selesai
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={activeOrder.items.length === 0}
                  onClick={() => setConfirmingDispatch(true)}
                  className="w-full py-3.5 bg-[#C6F232] hover:bg-[#B8E62B] disabled:bg-zinc-200 disabled:text-zinc-400 active:scale-[0.99] text-zinc-950 font-extrabold text-xs rounded-2xl shadow-lg shadow-[#C6F232]/25 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:cursor-not-allowed disabled:shadow-none"
                >
                  <Send className="w-4 h-4 stroke-[2.5]" />
                  Konfirmasi Delivery Order (DO) Selesai &amp; Potong Stok Gudang
                </button>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};

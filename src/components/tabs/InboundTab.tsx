import React, { useState, useEffect, useMemo } from 'react';
import {
  InventoryItem,
  InboundOrder,
  InboundItem,
  WarehouseLocation,
  WarehouseUser,
} from '../../types/warehouse';
import { CameraBarcodeScanner } from '../CameraBarcodeScanner';
import {
  PackageCheck,
  Truck,
  Scan,
  CheckCircle2,
  Plus,
  Building,
  Sparkles,
  ClipboardList,
  Search,
  Trash2,
  Link2,
  X,
} from 'lucide-react';
import { soundService } from '../../utils/audio';

interface InboundTabProps {
  inventory: InventoryItem[];
  inboundOrders: InboundOrder[];
  onSaveInboundOrders: (orders: InboundOrder[]) => void;
  onConfirmInboundReceipt: (order: InboundOrder) => void;
  onDeleteInboundOrder: (order: InboundOrder) => void;
  onLinkItemBarcode?: (sku: string, barcode: string) => void;
  activeWarehouse: WarehouseLocation;
  activeUser: WarehouseUser;
  onOpenTestBarcodes: () => void;
  externalBarcodeToScan?: string | null;
  onClearExternalBarcode?: () => void;
}

export const InboundTab: React.FC<InboundTabProps> = ({
  inventory,
  inboundOrders,
  onSaveInboundOrders,
  onConfirmInboundReceipt,
  onDeleteInboundOrder,
  onLinkItemBarcode,
  activeWarehouse,
  activeUser,
  onOpenTestBarcodes,
  externalBarcodeToScan,
  onClearExternalBarcode,
}) => {
  // Select active receiving order (prefer 'receiving' status)
  const [activeOrderId, setActiveOrderId] = useState<string>(
    inboundOrders.find((o) => o.status === 'receiving')?.id || inboundOrders[0]?.id || ''
  );

  useEffect(() => {
    if (inboundOrders.length === 0) {
      if (activeOrderId !== '') setActiveOrderId('');
      return;
    }
    const exists = inboundOrders.some((o) => o.id === activeOrderId);
    if (!exists) {
      const preferred =
        inboundOrders.find((o) => o.status === 'receiving')?.id || inboundOrders[0]?.id || '';
      setActiveOrderId(preferred);
    }
  }, [inboundOrders, activeOrderId]);

  const activeOrder =
    inboundOrders.find((o) => o.id === activeOrderId) ||
    inboundOrders.find((o) => o.status === 'receiving') ||
    inboundOrders[0];

  // Scanner & immediate feedback state
  const [showScanner, setShowScanner] = useState(false);
  const [lastScannedItemName, setLastScannedItemName] = useState<string | null>(null);
  const [lastScannedSku, setLastScannedSku] = useState<string | null>(null);

  // Optional inline catalog linker for unregistered SCAN-* barcodes already added to GR
  const [linkingScanSku, setLinkingScanSku] = useState<string | null>(null);
  const [linkSearchQuery, setLinkSearchQuery] = useState('');

  // Manual catalog search to add item to GR
  const [catalogSearch, setCatalogSearch] = useState('');

  // Inline receipt, clear items & delete GR confirmation (avoids iframe confirm issues)
  const [confirmingReceipt, setConfirmingReceipt] = useState(false);
  const [confirmingClearItems, setConfirmingClearItems] = useState(false);
  const [confirmingDeleteOrderId, setConfirmingDeleteOrderId] = useState<string | null>(null);

  // New PO / GR modal
  const [isCreatingPO, setIsCreatingPO] = useState(false);
  const [newPoNumber, setNewPoNumber] = useState('');
  const [newSupplier, setNewSupplier] = useState('');
  const [newSuratJalan, setNewSuratJalan] = useState('');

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
    order: InboundOrder,
    itemData: { sku: string; barcode: string; name: string; unit: string; binLocation?: string },
    qtyToAdd = 1
  ) => {
    if (order.status === 'completed') return;
    const existingIndex = order.items.findIndex(
      (it) =>
        it.sku.trim().toLowerCase() === itemData.sku.trim().toLowerCase() ||
        matchesBarcode(it.barcode, itemData.barcode)
    );

    let updatedItems: InboundItem[];
    let nextReceivedQty = qtyToAdd;
    let finalSku = itemData.sku;

    if (existingIndex >= 0) {
      const existing = order.items[existingIndex];
      finalSku = existing.sku;
      nextReceivedQty = existing.receivedQty + qtyToAdd;
      const updatedItem: InboundItem = {
        ...existing,
        receivedQty: nextReceivedQty,
        orderedQty: Math.max(existing.orderedQty, nextReceivedQty),
      };
      // Move recently scanned item to top so it's immediately visible in Daftar Item GR
      updatedItems = [
        updatedItem,
        ...order.items.filter((_, idx) => idx !== existingIndex),
      ];
    } else {
      const newItem: InboundItem = {
        sku: itemData.sku,
        barcode: itemData.barcode,
        name: itemData.name,
        orderedQty: qtyToAdd,
        receivedQty: qtyToAdd,
        unit: itemData.unit || 'PCS',
        binLocation: itemData.binLocation || 'A-01',
      };
      updatedItems = [newItem, ...order.items];
    }

    const updatedOrder: InboundOrder = {
      ...order,
      items: updatedItems,
      receiverOperator: activeUser.name,
    };

    const updatedOrders = inboundOrders.map((o) =>
      o.id === order.id ? updatedOrder : o
    );
    onSaveInboundOrders(updatedOrders);

    setLastScannedSku(finalSku);
    setLastScannedItemName(`${itemData.name} (Qty: ${nextReceivedQty})`);
    setLinkingScanSku(null);
    setLinkSearchQuery('');
    setConfirmingClearItems(false);
  };

  // Handle barcode scanned during inbound
  const handleBarcodeDecoded = (code: string) => {
    if (!activeOrder || activeOrder.status === 'completed') return;
    const rawTrimmed = code.trim();
    if (!rawTrimmed) return;

    // 1. Check if barcode or SKU matches any item already in GR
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
          binLocation: existingItem.binLocation,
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
          binLocation: master.defaultBin,
        },
        1
      );
      soundService.playSuccessChime();
      return;
    }

    // 3. Barcode not linked in catalog yet -> STILL add immediately to Daftar Item GR!
    const scanSku = `SCAN-${rawTrimmed.replace(/\s+/g, '').slice(0, 60)}`;
    addOrIncrementOrderItem(
      activeOrder,
      {
        sku: scanSku,
        barcode: rawTrimmed,
        name: `Item Scan (${rawTrimmed})`,
        unit: 'PCS',
        binLocation: 'A-01',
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

  const handleUpdateItemReceived = (sku: string, newQty: number) => {
    if (!activeOrder || activeOrder.status === 'completed') return;
    const validQty = Math.max(1, newQty);
    const updatedItems = activeOrder.items.map((it) =>
      it.sku === sku
        ? {
            ...it,
            receivedQty: validQty,
            orderedQty: Math.max(it.orderedQty, validQty),
          }
        : it
    );
    const updatedOrder = { ...activeOrder, items: updatedItems };
    const updatedOrders = inboundOrders.map((o) =>
      o.id === activeOrder.id ? updatedOrder : o
    );
    onSaveInboundOrders(updatedOrders);
  };

  const handleRemoveOrderItem = (sku: string) => {
    if (!activeOrder || activeOrder.status === 'completed') return;
    const updatedItems = activeOrder.items.filter((it) => it.sku !== sku);
    const updatedOrder = { ...activeOrder, items: updatedItems };
    const updatedOrders = inboundOrders.map((o) =>
      o.id === activeOrder.id ? updatedOrder : o
    );
    onSaveInboundOrders(updatedOrders);
    if (lastScannedSku === sku) {
      setLastScannedSku(null);
      setLastScannedItemName(null);
    }
  };

  const handleClearAllOrderItems = () => {
    if (!activeOrder || activeOrder.status === 'completed') return;
    const updatedOrder: InboundOrder = { ...activeOrder, items: [] };
    const updatedOrders = inboundOrders.map((o) =>
      o.id === activeOrder.id ? updatedOrder : o
    );
    onSaveInboundOrders(updatedOrders);
    setLastScannedSku(null);
    setLastScannedItemName(null);
    setLinkingScanSku(null);
    setConfirmingClearItems(false);
    setConfirmingReceipt(false);
  };

  const handleReplaceScanItemWithCatalog = (scanSku: string, catalogItem: InventoryItem) => {
    if (!activeOrder || activeOrder.status === 'completed') return;
    const scanLine = activeOrder.items.find((it) => it.sku === scanSku);
    if (!scanLine) return;

    if (onLinkItemBarcode && scanLine.barcode) {
      onLinkItemBarcode(catalogItem.sku, scanLine.barcode);
    }

    const existingCatalogIdx = activeOrder.items.findIndex((it) => it.sku === catalogItem.sku);
    let updatedItems: InboundItem[];
    let resultingQty = scanLine.receivedQty;

    if (existingCatalogIdx >= 0) {
      const existing = activeOrder.items[existingCatalogIdx];
      resultingQty = existing.receivedQty + scanLine.receivedQty;
      updatedItems = activeOrder.items
        .filter((it) => it.sku !== scanSku)
        .map((it) =>
          it.sku === catalogItem.sku
            ? {
                ...it,
                barcode: scanLine.barcode || it.barcode,
                receivedQty: resultingQty,
                orderedQty: Math.max(it.orderedQty, resultingQty),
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
              binLocation: catalogItem.defaultBin || it.binLocation,
            }
          : it
      );
    }

    const updatedOrder: InboundOrder = {
      ...activeOrder,
      items: updatedItems,
      receiverOperator: activeUser.name,
    };
    onSaveInboundOrders(
      inboundOrders.map((o) => (o.id === activeOrder.id ? updatedOrder : o))
    );

    setLastScannedSku(catalogItem.sku);
    setLastScannedItemName(`${catalogItem.name} (Qty: ${resultingQty})`);
    setLinkingScanSku(null);
    setLinkSearchQuery('');
    soundService.playSuccessChime();
  };

  const handleFinalizeReceipt = () => {
    if (!activeOrder || activeOrder.status === 'completed') return;
    setConfirmingReceipt(false);
    onConfirmInboundReceipt(activeOrder);
    soundService.playSuccessChime();
  };

  const handleCreateNewOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const poNum =
      newPoNumber.trim() ||
      `PO-${new Date().getFullYear()}-${Math.floor(Math.random() * 9000 + 1000)}`;
    const newOrder: InboundOrder = {
      id: 'inbound-' + Date.now(),
      poNumber: poNum,
      supplier: newSupplier.trim() || 'PT Supplier Logistik Terpadu',
      orderDate: new Date().toISOString().slice(0, 10),
      warehouse: activeWarehouse,
      status: 'receiving',
      suratJalanNumber: newSuratJalan.trim() || `SJ-${Date.now().toString().slice(-6)}`,
      receiverOperator: activeUser.name,
      notes: 'Penerimaan barang baru',
      items: [],
    };

    onSaveInboundOrders([newOrder, ...inboundOrders]);
    setActiveOrderId(newOrder.id);
    setIsCreatingPO(false);
    setNewPoNumber('');
    setNewSupplier('');
    setNewSuratJalan('');
    setLastScannedSku(null);
    setLastScannedItemName(null);
    setLinkingScanSku(null);
    setConfirmingClearItems(false);
    setConfirmingReceipt(false);
    setConfirmingDeleteOrderId(null);
    setShowScanner(true);
    soundService.playSuccessChime();
  };

  const handleConfirmDeleteActiveOrder = () => {
    if (!activeOrder || activeOrder.status === 'completed') return;
    onDeleteInboundOrder(activeOrder);
    setConfirmingDeleteOrderId(null);
    setConfirmingClearItems(false);
    setConfirmingReceipt(false);
    setLastScannedSku(null);
    setLastScannedItemName(null);
    setLinkingScanSku(null);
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
  const totalOrdered = activeOrder?.items.reduce((sum, it) => sum + it.orderedQty, 0) || 0;
  const totalReceived = activeOrder?.items.reduce((sum, it) => sum + it.receivedQty, 0) || 0;

  return (
    <div className="space-y-4 px-1 py-1 font-sans select-none pb-12">
      {/* Sub Fitur 1: Terima Barang Header & Dokumen PO */}
      <section className="bg-white border border-zinc-200/90 rounded-3xl p-4 sm:p-5 shadow-sm">
        <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-zinc-100">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 bg-emerald-50 text-emerald-700 rounded-xl border border-emerald-200 shrink-0">
              <Truck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs font-black text-zinc-950 uppercase tracking-wider truncate">
                GR (Good Receipt) - Barang Masuk
              </h2>
              <p className="text-[11px] text-zinc-500 truncate">
                Penerimaan Barang Dari Supplier / Vendor (Good Receipt)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsCreatingPO(!isCreatingPO)}
            className="text-[11px] font-extrabold bg-[#C6F232] hover:bg-[#B8E62B] text-zinc-950 px-3 py-1.5 rounded-xl flex items-center gap-1 cursor-pointer transition-colors shadow-xs shrink-0"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" /> Buat GR / PO Baru
          </button>
        </div>

        {/* Modal Buat PO Baru */}
        {isCreatingPO && (
          <form
            onSubmit={handleCreateNewOrder}
            className="p-3.5 mb-3 bg-[#F4F5F7] border border-emerald-300 rounded-2xl space-y-2.5 animate-in fade-in"
          >
            <div className="text-xs font-extrabold text-emerald-800">
              Buat Dokumen Penerimaan Good Receipt (GR) Baru
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-bold text-zinc-700 block mb-1">Nomor PO</label>
                <input
                  type="text"
                  value={newPoNumber}
                  onChange={(e) => setNewPoNumber(e.target.value)}
                  placeholder="PO-2026-0099"
                  className="w-full bg-white border border-zinc-200 rounded-xl px-3 py-2 text-xs font-semibold text-zinc-900 focus:outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-zinc-700 block mb-1">
                  No. Surat Jalan (SJ)
                </label>
                <input
                  type="text"
                  value={newSuratJalan}
                  onChange={(e) => setNewSuratJalan(e.target.value)}
                  placeholder="SJ-VND-5512"
                  className="w-full bg-white border border-zinc-200 rounded-xl px-3 py-2 text-xs font-semibold text-zinc-900 focus:outline-none focus:border-zinc-900"
                />
              </div>
            </div>
            <div>
              <label className="text-[11px] font-bold text-zinc-700 block mb-1">
                Nama Supplier / Vendor
              </label>
              <input
                type="text"
                value={newSupplier}
                onChange={(e) => setNewSupplier(e.target.value)}
                placeholder="PT Mitra Perkasa Indonesia"
                className="w-full bg-white border border-zinc-200 rounded-xl px-3 py-2 text-xs font-semibold text-zinc-900 focus:outline-none focus:border-zinc-900"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsCreatingPO(false)}
                className="px-3 py-1.5 text-xs font-bold text-zinc-600 hover:text-zinc-900 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 bg-[#18181B] hover:bg-zinc-800 text-[#C6F232] text-xs font-bold rounded-xl cursor-pointer"
              >
                Simpan &amp; Mulai Terima
              </button>
            </div>
          </form>
        )}

        {/* PO Selector Tabs */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 mb-3 scrollbar-none">
          {inboundOrders.map((order) => (
            <button
              key={order.id}
              type="button"
              onClick={() => {
                setActiveOrderId(order.id);
                setLastScannedSku(null);
                setLastScannedItemName(null);
                setLinkingScanSku(null);
                setConfirmingClearItems(false);
                setConfirmingReceipt(false);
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
                    activeOrder?.id === order.id ? 'text-[#C6F232]' : 'text-emerald-700'
                  }`}
                >
                  {order.poNumber}
                </span>
                <span
                  className={`text-[9px] px-1.5 py-0.5 rounded-full font-mono font-bold ${
                    order.status === 'completed'
                      ? activeOrder?.id === order.id
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-emerald-100 text-emerald-700'
                      : activeOrder?.id === order.id
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-amber-100 text-amber-700'
                  }`}
                >
                  {order.status === 'completed' ? 'SELESAI' : 'PROSES'}
                </span>
              </div>
              <div
                className={`text-[11px] truncate max-w-[140px] mt-0.5 ${
                  activeOrder?.id === order.id ? 'text-zinc-300' : 'text-zinc-500'
                }`}
              >
                {order.supplier}
              </div>
            </button>
          ))}
        </div>

        {/* Active PO Details Card */}
        {activeOrder ? (
          <div className="bg-[#F4F5F7] border border-zinc-200/80 rounded-2xl p-3.5 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-xs font-extrabold text-zinc-950 flex items-center gap-1.5">
                  <Building className="w-3.5 h-3.5 text-zinc-500" /> {activeOrder.supplier}
                </h3>
                <p className="text-[11px] text-zinc-600 mt-0.5">
                  Surat Jalan:{' '}
                  <span className="text-zinc-900 font-mono font-bold">
                    {activeOrder.suratJalanNumber}
                  </span>{' '}
                  · Tgl: <span className="text-zinc-900 font-semibold">{activeOrder.orderDate}</span>
                </p>
                <p className="text-[11px] text-zinc-600">
                  Tujuan:{' '}
                  <span className="text-emerald-700 font-bold">{activeOrder.warehouse}</span> ·
                  Penerima:{' '}
                  <span className="text-zinc-800 font-semibold">{activeOrder.receiverOperator}</span>
                </p>
              </div>

              <div className="text-right shrink-0">
                <div className="text-xs font-mono font-black text-zinc-950">
                  <span className="text-emerald-600">{totalReceived}</span> / {totalOrdered} Unit
                </div>
                <span className="text-[10px] text-zinc-500 font-semibold">Total Diterima</span>
              </div>
            </div>

            {/* Progress bar */}
            <div className="w-full bg-zinc-200 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-emerald-500 h-1.5 rounded-full transition-all duration-300"
                style={{
                  width: `${totalOrdered > 0 ? Math.min(100, (totalReceived / totalOrdered) * 100) : 0}%`,
                }}
              />
            </div>

            {/* Delete non-completed GR action */}
            {activeOrder.status !== 'completed' && (
              <div className="pt-1.5 border-t border-zinc-200/70 flex items-center justify-between gap-2 flex-wrap">
                {confirmingDeleteOrderId === activeOrder.id ? (
                  <div className="w-full flex items-center justify-between gap-2 bg-red-50 border border-red-200 rounded-xl px-2.5 py-2 animate-in fade-in">
                    <span className="text-[11px] font-bold text-red-700">
                      Hapus dokumen GR <span className="font-mono">{activeOrder.poNumber}</span> dari daftar?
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
                      Dokumen GR berstatus <strong className="text-amber-700">PROSES</strong> dapat dihapus jika batal.
                    </span>
                    <button
                      type="button"
                      onClick={() => setConfirmingDeleteOrderId(activeOrder.id)}
                      className="text-[11px] font-bold text-red-600 hover:text-red-700 bg-white hover:bg-red-50 border border-red-200 px-2.5 py-1 rounded-xl flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                    >
                      <Trash2 className="w-3 h-3" /> Hapus GR
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        ) : (
          !isCreatingPO && (
            <div className="text-xs text-zinc-500 py-4 text-center bg-[#F4F5F7] border border-zinc-200/80 rounded-2xl">
              Belum ada dokumen GR / PO. Klik tombol &ldquo;Buat GR / PO Baru&rdquo; untuk memulai.
            </div>
          )
        )}
      </section>

      {/* Sub Fitur 2: Scan Barang Datang */}
      {activeOrder && (
        <section className="bg-white border border-zinc-200/90 rounded-3xl p-4 sm:p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-100 flex-wrap">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-[#18181B] text-[#C6F232] rounded-xl">
                <Scan className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-black text-zinc-950 uppercase tracking-wider">
                  Scan Barang Datang (GR)
                </h3>
                <p className="text-[11px] text-zinc-500">
                  Scan barcode item untuk langsung masuk &amp; atur Qty diterima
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

          {/* IMMEDIATE INTERACTIVE SCANNED ITEM CARD */}
          {lastScannedItemObj && (
            <div className="p-3.5 bg-zinc-950 text-white border-2 border-[#C6F232] rounded-2xl shadow-md space-y-2.5 animate-in fade-in">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <CheckCircle2 className="w-4 h-4 text-[#C6F232] shrink-0" />
                    <span className="text-[10px] font-mono font-black uppercase text-[#C6F232]">
                      Masuk ke Daftar GR — Atur Qty Terima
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
                  <span className="text-[11px] font-bold text-zinc-300">Qty Terima:</span>
                  <div className="flex items-center bg-zinc-900 border border-zinc-700 rounded-xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateItemReceived(
                          lastScannedItemObj.sku,
                          lastScannedItemObj.receivedQty - 1
                        )
                      }
                      className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-white text-sm font-black cursor-pointer"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min="0"
                      value={lastScannedItemObj.receivedQty}
                      onChange={(e) =>
                        handleUpdateItemReceived(
                          lastScannedItemObj.sku,
                          parseInt(e.target.value) || 0
                        )
                      }
                      className="w-14 bg-zinc-950 text-center py-1.5 text-sm font-black text-[#C6F232] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateItemReceived(
                          lastScannedItemObj.sku,
                          lastScannedItemObj.receivedQty + 1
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

          {/* OPTIONAL CATALOG LINKER FOR SCAN-* ITEM ALREADY IN GR */}
          {linkingScanSku && (
            <div className="p-3.5 bg-amber-50 border-2 border-amber-400 rounded-2xl space-y-2.5 animate-in fade-in">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-black text-amber-900">
                    <Link2 className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Hubungkan Item Scan ke Produk Katalog</span>
                  </div>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    Pilih produk di bawah agar stok gudang bertambah otomatis saat GR dikonfirmasi:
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
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>
                Hasil Scan Terakhir: <strong>{lastScannedItemName}</strong>
              </span>
            </div>
          )}

          {/* Manual Quick Catalog Search to Add Products to GR */}
          <div className="pt-1 space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Cari & tambah produk ke GR (ketik SKU / Nama / Barcode)..."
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
                          binLocation: inv.defaultBin,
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

          {/* List Item Receiving & Validation */}
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h4 className="text-xs font-black text-zinc-950 uppercase tracking-wider flex items-center gap-1.5">
                <ClipboardList className="w-3.5 h-3.5 text-zinc-500" /> Daftar Item GR &amp;
                Validasi Terima ({activeOrder.items.length})
              </h4>

              {activeOrder.items.length > 0 && activeOrder.status !== 'completed' && (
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
                Daftar Item GR kosong. Scan barcode barang untuk memasukkannya ke daftar GR ini.
              </div>
            ) : (
              <div className="space-y-2">
                {activeOrder.items.map((item) => {
                  const master = inventory.find((m) => m.sku === item.sku);
                  const currentPhysicalStock = master
                    ? master.stock[activeOrder.warehouse] || 0
                    : 0;
                  const isComplete = item.receivedQty >= item.orderedQty && item.receivedQty > 0;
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
                            Barcode: {item.barcode} · Rak:{' '}
                            <span className="text-zinc-900 font-bold">{item.binLocation}</span> ·
                            Stok Saat Ini:{' '}
                            <span className="text-emerald-700 font-bold">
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
                              Hubungkan ke Katalog (agar stok bertambah)
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                              isComplete
                                ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                                : item.receivedQty > 0
                                ? 'bg-blue-100 text-blue-700 border border-blue-200'
                                : 'bg-zinc-200 text-zinc-600'
                            }`}
                          >
                            {isComplete ? '✓ LENGKAP' : `${item.receivedQty}/${item.orderedQty}`}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveOrderItem(item.sku)}
                            className="p-1 text-zinc-400 hover:text-red-600 rounded-lg cursor-pointer"
                            title="Hapus item dari GR"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Quantity counter and verification */}
                      <div className="flex items-center justify-between pt-2 border-t border-zinc-200/70">
                        <div className="text-xs text-zinc-600 font-mono">
                          Target PO: <strong className="text-zinc-950">{item.orderedQty}</strong>{' '}
                          {item.unit}
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold text-zinc-600">Diterima:</span>
                          <div className="flex items-center bg-white border border-zinc-200 rounded-xl overflow-hidden">
                            <button
                              type="button"
                              disabled={item.receivedQty <= 1}
                              onClick={() =>
                                handleUpdateItemReceived(
                                  item.sku,
                                  Math.max(1, item.receivedQty - 1)
                                )
                              }
                              className="px-2.5 py-1 bg-zinc-100 text-zinc-900 hover:bg-zinc-200 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-black cursor-pointer"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              min="1"
                              value={item.receivedQty}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) =>
                                handleUpdateItemReceived(
                                  item.sku,
                                  Math.max(1, parseInt(e.target.value, 10) || 1)
                                )
                              }
                              className="w-12 bg-white text-center py-1 text-xs font-extrabold text-emerald-700 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateItemReceived(item.sku, item.receivedQty + 1)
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

            {/* Tombol Konfirmasi Selesai Terima */}
            <div className="pt-2">
              {activeOrder.status === 'completed' ? (
                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      GR {activeOrder.poNumber} sudah dikonfirmasi &amp; masuk stok.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsCreatingPO(true)}
                    className="text-[11px] font-extrabold bg-[#18181B] text-[#C6F232] px-3 py-1.5 rounded-xl shrink-0 cursor-pointer"
                  >
                    + Buat GR Baru
                  </button>
                </div>
              ) : confirmingReceipt ? (
                <div className="p-3 bg-zinc-950 text-white rounded-2xl space-y-2.5">
                  <p className="text-xs font-semibold text-zinc-200">
                    Konfirmasi penerimaan barang untuk{' '}
                    <strong className="text-[#C6F232]">{activeOrder.poNumber}</strong>? Saldo stok{' '}
                    <strong>{activeOrder.warehouse}</strong> akan bertambah dan dicatat ke Kartu Stok.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmingReceipt(false)}
                      className="flex-1 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold rounded-xl cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleFinalizeReceipt}
                      className="flex-2 py-2 bg-[#C6F232] hover:bg-[#B8E62B] text-zinc-950 text-xs font-extrabold rounded-xl cursor-pointer"
                    >
                      Ya, Tambah Stok &amp; Selesai
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={activeOrder.items.length === 0}
                  onClick={() => setConfirmingReceipt(true)}
                  className="w-full py-3.5 bg-[#C6F232] hover:bg-[#B8E62B] disabled:bg-zinc-200 disabled:text-zinc-400 active:scale-[0.99] text-zinc-950 font-extrabold text-xs rounded-2xl shadow-lg shadow-[#C6F232]/25 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:cursor-not-allowed disabled:shadow-none"
                >
                  <PackageCheck className="w-4 h-4 stroke-[2.5]" />
                  Konfirmasi Good Receipt (GR) Selesai &amp; Tambah Saldo Stok
                </button>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};

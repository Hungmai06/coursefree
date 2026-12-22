'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  X,
  CheckCircle2,
  QrCode,
  Copy,
  Check,
  RefreshCw,
  Play,
  BookOpen,
  Lock,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { formatVnd } from '@/lib/utils';
import { Button } from '../ui/Button';
import { GoogleAuthButton } from '../auth/GoogleAuthButton';

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  course?: { id: string; title: string; price: number; firstLessonId?: string | null } | null;
  combo?: { id: string; title: string; price: number; courses?: { id: string; title: string }[] } | null;
  onSuccess?: () => void;
}

export function CheckoutModal({ isOpen, onClose, course, combo, onSuccess }: CheckoutModalProps) {
  const { user, isGoogleConfigured } = useAuth();
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [orderData, setOrderData] = useState<any>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [isPaid, setIsPaid] = useState(false);

  const itemTitle = course?.title || combo?.title || '';
  const itemPrice = course?.price ?? combo?.price ?? 0;

  useEffect(() => {
    if (!isOpen) {
      setOrderData(null);
      setErrorMsg('');
      setIsPaid(false);
      return;
    }

    if (!user || (!course && !combo)) return;

    const createOrder = async () => {
      try {
        setLoading(true);
        setErrorMsg('');
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(course ? { courseId: course.id } : { comboId: combo?.id }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error || 'Không thể tạo đơn hàng');
          return;
        }
        setOrderData(data);
        if (data.order?.status === 'paid') {
          setIsPaid(true);
          onSuccess?.();
        }
      } catch {
        setErrorMsg('Lỗi kết nối máy chủ khi tạo đơn hàng');
      } finally {
        setLoading(false);
      }
    };

    createOrder();
  }, [isOpen, user?.id, course?.id, combo?.id]);

  // Kiểm tra trạng thái thanh toán từ backend định kỳ
  const checkOrderStatus = async () => {
    if (!orderData?.order?.orderCode || isPaid) return;
    try {
      setChecking(true);
      const res = await fetch(`/api/orders/${encodeURIComponent(orderData.order.orderCode)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.order?.status === 'paid') {
          setIsPaid(true);
          onSuccess?.();
        } else if (data.order?.status === 'failed' || data.order?.status === 'cancelled') {
          setErrorMsg('Giao dịch đã bị hủy hoặc thất bại.');
        }
      }
    } catch {
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !orderData?.order?.orderCode || isPaid) return;
    const timer = setInterval(checkOrderStatus, 4500);
    return () => clearInterval(timer);
  }, [isOpen, orderData?.order?.orderCode, isPaid]);

  if (!isOpen) return null;

  const learnHref = course
    ? course.firstLessonId
      ? `/watch/${course.id}/${course.firstLessonId}`
      : `/courses/${course.id}`
    : '/my-courses';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl p-6 relative max-h-[92vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 cursor-pointer"
          aria-label="Đóng"
        >
          <X className="w-4 h-4" />
        </button>

        {!user ? (
          <div className="text-center space-y-4 py-4">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center mx-auto text-blue-600">
              <Lock className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Đăng nhập để mua khóa học</h3>
              <p className="text-xs text-slate-500 mt-1">
                Vui lòng đăng nhập bằng tài khoản Google để hệ thống gắn quyền sở hữu khóa học vào tài khoản của bạn.
              </p>
            </div>
            {isGoogleConfigured ? (
              <div className="flex justify-center py-2">
                <GoogleAuthButton />
              </div>
            ) : (
              <p className="text-xs text-amber-700 bg-amber-50 p-3 rounded-xl">
                Chưa cấu hình Google Client ID trong Frontend/.env.local.
              </p>
            )}
          </div>
        ) : isPaid ? (
          <div className="text-center space-y-5 py-4">
            <div className="w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto text-emerald-600">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg font-bold text-slate-900">
                Bạn đã sở hữu khóa học. Bắt đầu học ngay!
              </h3>
              <p className="text-xs text-slate-600">
                Giao dịch <strong>{orderData?.order?.orderCode}</strong> đã được xác nhận hợp lệ và kích hoạt quyền truy cập.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <Link href={learnHref} className="flex-1" onClick={onClose}>
                <Button variant="primary" size="md" className="w-full gap-1.5 font-semibold">
                  <Play className="w-4 h-4 fill-current" />
                  Vào học ngay
                </Button>
              </Link>
              <Link href="/my-courses" className="flex-1" onClick={onClose}>
                <Button variant="secondary" size="md" className="w-full gap-1.5 font-semibold">
                  <BookOpen className="w-4 h-4" />
                  Xem khóa học của tôi
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-blue-600 font-bold">
                Thanh toán khóa học
              </span>
              <h3 className="text-base font-bold text-slate-900 mt-0.5 line-clamp-2">{itemTitle}</h3>
              <p className="text-xl font-bold text-blue-600 mt-1">{formatVnd(itemPrice)}</p>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {loading ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Đang khởi tạo mã đơn hàng...
              </div>
            ) : orderData ? (
              <div className="space-y-4">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col items-center text-center space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <QrCode className="w-4 h-4 text-blue-600" />
                    <span>Quét mã VietQR để thanh toán</span>
                  </div>
                  <img
                    src={orderData.paymentInfo?.qrUrl}
                    alt="QR Thanh toán"
                    className="w-44 h-44 rounded-lg border border-slate-200 bg-white object-contain p-1"
                  />
                  <div className="w-full space-y-1.5 text-xs text-left bg-white p-3 rounded-lg border border-slate-200">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Ngân hàng:</span>
                      <span className="font-semibold text-slate-900">{orderData.paymentInfo?.bankId}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Số tài khoản:</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {orderData.paymentInfo?.accountNo}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">Nội dung CK:</span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(orderData.order.orderCode);
                          setCopiedCode(true);
                          setTimeout(() => setCopiedCode(false), 1800);
                        }}
                        className="inline-flex items-center gap-1 font-mono font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded cursor-pointer"
                      >
                        {orderData.order.orderCode}
                        {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="text-[11px] text-slate-500 leading-relaxed">
                  Hệ thống chỉ kích hoạt khóa học sau khi giao dịch được xác nhận hợp lệ từ ngân hàng / Admin.
                </div>

                <Button
                  variant="primary"
                  size="md"
                  onClick={checkOrderStatus}
                  disabled={checking}
                  className="w-full gap-2 font-semibold"
                >
                  <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
                  {checking ? 'Đang kiểm tra giao dịch...' : 'Kiểm tra trạng thái thanh toán'}
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

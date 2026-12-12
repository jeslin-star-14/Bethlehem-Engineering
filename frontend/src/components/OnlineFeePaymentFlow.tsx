import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Download,
  ShieldCheck,
} from 'lucide-react';
import { ApiError, publicFeeApi, studentApi } from '../api/client';
import type {
  PayableFeeItem,
  RazorpayCreateOrderResponse,
  RazorpayVerifyPaymentResponse,
} from '../types/auth';
import { downloadFeeReceiptHtml } from '../utils/feeReceipt';

function loadRazorpayCheckoutScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if ((window as unknown as { Razorpay?: unknown }).Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

interface VerifiedStudentFeeState {
  student_name: string;
  reg_no: string;
  department: string;
  payable_items: PayableFeeItem[];
}

export function OnlineFeePaymentFlow({
  studentToken,
  backLabel = 'Back to Login',
  onBack,
  onPaymentCompleted,
}: {
  studentToken?: string;
  backLabel?: string;
  onBack: () => void;
  onPaymentCompleted?: () => void;
}) {
  const [checkRegNo, setCheckRegNo] = useState('');
  const [checkDob, setCheckDob] = useState('');
  const [checkName, setCheckName] = useState('');
  const [verifyingIdentity, setVerifyingIdentity] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [publicPaymentToken, setPublicPaymentToken] = useState<string | null>(null);
  const [verifiedData, setVerifiedData] = useState<VerifiedStudentFeeState | null>(null);
  const [payAmounts, setPayAmounts] = useState<Record<number, string>>({});
  const [payerPhone, setPayerPhone] = useState('');
  const [payerEmail, setPayerEmail] = useState('');
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [activeOrder, setActiveOrder] = useState<{
    order: RazorpayCreateOrderResponse;
    items: Array<{ fee_id: number; amount_inr: number }>;
    summaryTitle: string;
  } | null>(null);
  const [checkoutMethod, setCheckoutMethod] = useState<
    'UPI / QR' | 'Debit / Credit Card' | 'NetBanking'
  >('UPI / QR');
  const [completingPayment, setCompletingPayment] = useState(false);
  const [paymentReceiptResult, setPaymentReceiptResult] = useState<{
    res: RazorpayVerifyPaymentResponse;
    summaryTitle: string;
    studentName: string;
    regNo: string;
    department: string;
  } | null>(null);

  useEffect(() => {
    if (studentToken) return;
    if (!publicPaymentToken && !verifiedData && !activeOrder) return;

    const triggerPublicSecurityReset = (reason: string) => {
      if (publicPaymentToken) {
        void publicFeeApi.logout(publicPaymentToken, reason).catch(() => {});
      }
      setPublicPaymentToken(null);
      setVerifiedData(null);
      setPayAmounts({});
      setActiveOrder(null);
      setPaymentReceiptResult(null);
      setVerifyError(
        'Fee payment session signed out from database for security after back navigation.'
      );
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Backspace') return;
      const el = event.target as HTMLElement | null;
      const isEditable =
        Boolean(el) &&
        (el?.tagName === 'INPUT' ||
          el?.tagName === 'TEXTAREA' ||
          el?.tagName === 'SELECT' ||
          Boolean(el?.isContentEditable));
      if (!isEditable) {
        event.preventDefault();
        triggerPublicSecurityReset('Backspace key pressed outside input on public fee payment page.');
      }
    };

    const onPopState = () => {
      triggerPublicSecurityReset('Browser Back pressed during active public fee payment session.');
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('popstate', onPopState);
    };
  }, [studentToken, publicPaymentToken, verifiedData, activeOrder]);

  const handleCheckPayable = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyError(null);
    setPayError(null);
    setPaymentReceiptResult(null);
    setVerifyingIdentity(true);
    try {
      let nextState: VerifiedStudentFeeState;
      if (studentToken) {
        const res = await studentApi.verifyPayableFees(studentToken, {
          reg_no: checkRegNo,
          date_of_birth: checkDob,
          full_name: checkName,
        });
        nextState = res;
      } else {
        const res = await publicFeeApi.verifyStudent({
          reg_no: checkRegNo,
          date_of_birth: checkDob,
          full_name: checkName,
        });
        setPublicPaymentToken(res.payment_token);
        nextState = res;
      }
      setVerifiedData(nextState);
      const initialAmounts: Record<number, string> = {};
      for (const item of nextState.payable_items) {
        initialAmounts[item.fee_id] = '';
      }
      setPayAmounts(initialAmounts);
    } catch (err) {
      setVerifiedData(null);
      setPublicPaymentToken(null);
      setVerifyError(
        err instanceof ApiError
          ? err.message
          : 'Unable to verify Roll Number, Date of Birth, and Name.'
      );
    } finally {
      setVerifyingIdentity(false);
    }
  };

  const enteredItems = (verifiedData?.payable_items || [])
    .map((item) => {
      const parsed = Number.parseInt((payAmounts[item.fee_id] || '').trim(), 10);
      return {
        item,
        amount: Number.isNaN(parsed) ? 0 : parsed,
      };
    })
    .filter((entry) => entry.amount > 0);

  const hasOverLimit = enteredItems.some((entry) => entry.amount > entry.item.due_amount_inr);
  const totalPayingNow = enteredItems.reduce((sum, entry) => sum + entry.amount, 0);
  const phoneDigits = payerPhone.replace(/\D/g, '');
  const isPhoneValid = phoneDigits.length >= 10;
  const isEmailValid = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(payerEmail.trim());
  const canActivateRazorpay =
    Boolean(verifiedData) &&
    enteredItems.length > 0 &&
    !hasOverLimit &&
    totalPayingNow > 0 &&
    isPhoneValid &&
    isEmailValid &&
    !creatingOrder;

  const finalizeVerifiedPayment = async (
    orderId: string,
    paymentId: string,
    signature: string | undefined,
    itemsPayload: Array<{ fee_id: number; amount_inr: number }>,
    summaryTitle: string
  ) => {
    setCompletingPayment(true);
    setPayError(null);
    try {
      const verifyPayload = {
        order_id: orderId,
        payment_id: paymentId,
        signature,
        phone: payerPhone.trim(),
        email: payerEmail.trim(),
        items: itemsPayload,
      };
      let verified: RazorpayVerifyPaymentResponse;
      if (studentToken) {
        verified = await studentApi.verifyRazorpayFeePayment(studentToken, verifyPayload);
      } else if (publicPaymentToken) {
        verified = await publicFeeApi.verifyRazorpayPayment(publicPaymentToken, verifyPayload);
      } else {
        throw new Error('Payment session expired. Please verify your details again.');
      }

      setActiveOrder(null);
      setPaymentReceiptResult({
        res: verified,
        summaryTitle,
        studentName: verifiedData?.student_name || checkName,
        regNo: verifiedData?.reg_no || checkRegNo,
        department: verifiedData?.department || 'Engineering',
      });
      onPaymentCompleted?.();

      if (verifiedData) {
        const refreshed = studentToken
          ? await studentApi.verifyPayableFees(studentToken, {
              reg_no: checkRegNo,
              date_of_birth: checkDob,
              full_name: checkName,
            })
          : await publicFeeApi.verifyStudent({
              reg_no: checkRegNo,
              date_of_birth: checkDob,
              full_name: checkName,
            });
        if ('payment_token' in refreshed) {
          setPublicPaymentToken(refreshed.payment_token);
        }
        setVerifiedData(refreshed);
        const resetAmounts: Record<number, string> = {};
        for (const item of refreshed.payable_items) {
          resetAmounts[item.fee_id] = '';
        }
        setPayAmounts(resetAmounts);
      }
    } catch (err) {
      setPayError(
        err instanceof ApiError
          ? err.message
          : 'Razorpay payment verification failed. Fee ledger was not changed.'
      );
    } finally {
      setCompletingPayment(false);
    }
  };

  const handleActivateRazorpay = async () => {
    if (!canActivateRazorpay || !verifiedData) return;
    setPayError(null);
    setCreatingOrder(true);
    const itemsPayload = enteredItems.map((entry) => ({
      fee_id: entry.item.fee_id,
      amount_inr: entry.amount,
    }));
    const orderPayload = {
      reg_no: checkRegNo,
      date_of_birth: checkDob,
      full_name: checkName,
      phone: payerPhone.trim(),
      email: payerEmail.trim(),
      items: itemsPayload,
    };

    try {
      let order: RazorpayCreateOrderResponse;
      if (studentToken) {
        order = await studentApi.createRazorpayFeeOrder(studentToken, orderPayload);
      } else if (publicPaymentToken) {
        order = await publicFeeApi.createRazorpayOrder(publicPaymentToken, orderPayload);
      } else {
        setPayError('Please verify student details first.');
        return;
      }

      if (order.mode === 'LIVE') {
        const loaded = await loadRazorpayCheckoutScript();
        const RazorpayCtor = (
          window as unknown as {
            Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
          }
        ).Razorpay;
        if (!loaded || !RazorpayCtor) {
          setPayError('Unable to load Razorpay Checkout script. Please try again.');
          return;
        }
        const rzp = new RazorpayCtor({
          key: order.key_id,
          amount: order.amount_paise,
          currency: order.currency,
          name: order.merchant_name,
          description: order.summary_title,
          order_id: order.order_id,
          prefill: {
            name: order.student_name,
            email: order.email,
            contact: order.phone,
          },
          handler: (response: {
            razorpay_payment_id: string;
            razorpay_order_id: string;
            razorpay_signature: string;
          }) => {
            finalizeVerifiedPayment(
              response.razorpay_order_id || order.order_id,
              response.razorpay_payment_id,
              response.razorpay_signature,
              itemsPayload,
              order.summary_title
            );
          },
        });
        rzp.open();
        return;
      }

      setActiveOrder({ order, items: itemsPayload, summaryTitle: order.summary_title });
    } catch (err) {
      setPayError(
        err instanceof ApiError ? err.message : 'Unable to start Razorpay checkout session.'
      );
    } finally {
      setCreatingOrder(false);
    }
  };

  return (
    <div className="sp-section-stack">
      <div className="sp-section-header">
        <div>
          <h1 className="sp-page-title">Online Fee Payment</h1>
          <p className="sp-page-subtitle">
            Verify Roll Number, Date of Birth, and Name to check payable fees and pay via Razorpay.
          </p>
        </div>
        <button type="button" className="sp-day-btn sp-ht-action-btn" onClick={onBack}>
          <ArrowLeft size={14} />
          <span>{backLabel}</span>
        </button>
      </div>

      <div className="sp-panel">
        <h2 className="sp-panel-title">Step 1 · Verify Student Details &amp; Check Payable Fees</h2>
        {verifyError && <div className="form-error">{verifyError}</div>}
        <form className="sp-form-grid" onSubmit={handleCheckPayable}>
          <div className="field-group">
            <label htmlFor="pay-reg-no">Roll / Register Number</label>
            <input
              id="pay-reg-no"
              className="plain-input sp-input"
              placeholder="e.g. BET24CS001"
              value={checkRegNo}
              onChange={(e) => setCheckRegNo(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label htmlFor="pay-dob">Date of Birth</label>
            <input
              id="pay-dob"
              type="date"
              className="plain-input sp-input"
              value={checkDob}
              onChange={(e) => setCheckDob(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label htmlFor="pay-full-name">Actual Student Name</label>
            <input
              id="pay-full-name"
              className="plain-input sp-input"
              placeholder="Enter full name as per student record"
              value={checkName}
              onChange={(e) => setCheckName(e.target.value)}
              required
            />
          </div>

          <div className="field-group sp-pay-verify-btn-wrap">
            <label>&nbsp;</label>
            <button type="submit" className="btn-admin-dark sp-btn" disabled={verifyingIdentity}>
              {verifyingIdentity ? 'Checking...' : 'Check Payable Fees'}
            </button>
          </div>
        </form>
      </div>

      {paymentReceiptResult && (
        <div className="sp-panel sp-pay-success-panel">
          <div className="sp-pay-success-head">
            <CheckCircle2 size={20} />
            <div>
              <strong>{paymentReceiptResult.res.message}</strong>
              <div className="sp-pay-success-meta">
                Razorpay Payment ID:{' '}
                <span className="sp-mono">{paymentReceiptResult.res.payment_id}</span> · Receipt
                No: <span className="sp-mono">{paymentReceiptResult.res.receipt_no}</span> · Paid
                At: {paymentReceiptResult.res.paid_at_label}
              </div>
              <div className="sp-pay-success-meta">
                SMS: {paymentReceiptResult.res.sms_status} · Email:{' '}
                {paymentReceiptResult.res.email_status}
              </div>
            </div>
          </div>
          <div className="fp-actions-row">
            <button
              type="button"
              className="btn-admin-dark sp-btn sp-ht-action-btn"
              onClick={() =>
                downloadFeeReceiptHtml(
                  {
                    receipt_no: paymentReceiptResult.res.receipt_no,
                    date_time: paymentReceiptResult.res.paid_at_label,
                    title: paymentReceiptResult.summaryTitle,
                    amount_inr: paymentReceiptResult.res.amount_inr,
                    status: 'Paid',
                  },
                  {
                    name: paymentReceiptResult.studentName,
                    regNo: paymentReceiptResult.regNo,
                    department: paymentReceiptResult.department,
                  }
                )
              }
            >
              <Download size={14} />
              <span>Download A4 Receipt</span>
            </button>
            {studentToken && (
              <button type="button" className="sp-day-btn" onClick={onBack}>
                View All Fee Receipts
              </button>
            )}
          </div>
        </div>
      )}

      {verifiedData && (
        <div className="sp-panel">
          <div className="sp-panel-head-row">
            <div>
              <h2 className="sp-panel-title">Step 2 · Payable Fee List &amp; Amount Entry</h2>
              <p className="sp-pay-verified-sub">
                Verified: <strong>{verifiedData.student_name}</strong> ({verifiedData.reg_no} ·{' '}
                {verifiedData.department})
              </p>
            </div>
            <span className="sp-residence-tag">
              Total Paying Now: ₹{totalPayingNow.toLocaleString('en-IN')}
            </span>
          </div>

          {payError && <div className="form-error">{payError}</div>}

          {verifiedData.payable_items.length === 0 ? (
            <p className="muted-copy">All semester fees are settled. Zero balance remaining.</p>
          ) : (
            <>
              <div className="table-wrap">
                <table className="sp-table">
                  <thead>
                    <tr>
                      <th>Fee Title</th>
                      <th className="sp-num">Paid So Far</th>
                      <th className="sp-num">Balance Due</th>
                      <th className="sp-num">Amount Paying (INR)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {verifiedData.payable_items.map((item) => {
                      const rawVal = payAmounts[item.fee_id] ?? '';
                      const numericVal = Number.parseInt(rawVal.trim(), 10) || 0;
                      const over = numericVal > item.due_amount_inr;
                      return (
                        <tr key={item.fee_id}>
                          <td>{item.title}</td>
                          <td className="sp-num">₹{item.paid_amount_inr.toLocaleString('en-IN')}</td>
                          <td className="sp-num">
                            <strong>₹{item.due_amount_inr.toLocaleString('en-IN')}</strong>
                          </td>
                          <td className="sp-num">
                            <div className="sp-pay-input-cell">
                              <input
                                type="number"
                                min={0}
                                max={item.due_amount_inr}
                                className={`plain-input sp-input sp-pay-amt-input${over ? ' sp-pay-input-err' : ''}`}
                                placeholder="0"
                                value={rawVal}
                                onChange={(e) =>
                                  setPayAmounts((prev) => ({
                                    ...prev,
                                    [item.fee_id]: e.target.value,
                                  }))
                                }
                              />
                              {over && (
                                <span className="sp-pay-err-hint">
                                  Max ₹{item.due_amount_inr.toLocaleString('en-IN')}
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="sp-pay-contact-box">
                <h3 className="sp-pay-subhead">Step 3 · Payer Contact &amp; Razorpay Payment</h3>
                <div className="sp-form-grid">
                  <div className="field-group">
                    <label htmlFor="payer-phone">Phone Number</label>
                    <input
                      id="payer-phone"
                      type="tel"
                      className="plain-input sp-input"
                      placeholder="Enter 10-digit phone number"
                      value={payerPhone}
                      onChange={(e) => setPayerPhone(e.target.value)}
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor="payer-email">Email ID</label>
                    <input
                      id="payer-email"
                      type="email"
                      className="plain-input sp-input"
                      placeholder="Enter email address"
                      value={payerEmail}
                      onChange={(e) => setPayerEmail(e.target.value)}
                    />
                  </div>
                </div>
                <div className="sp-pay-razorpay-bar">
                  <span className="sp-pay-note">
                    SMS and Email alerts will be connected later. Enter a payable amount, phone
                    number, and email ID to activate Razorpay.
                  </span>
                  <button
                    type="button"
                    className="btn-admin-dark sp-btn sp-ht-action-btn"
                    disabled={!canActivateRazorpay}
                    onClick={handleActivateRazorpay}
                  >
                    <CreditCard size={15} />
                    <span>
                      {creatingOrder
                        ? 'Initializing Razorpay...'
                        : totalPayingNow > 0
                          ? `Pay ₹${totalPayingNow.toLocaleString('en-IN')} with Razorpay`
                          : 'Pay with Razorpay'}
                    </span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {activeOrder && (
        <div
          className="sp-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sp-rzp-checkout-title"
        >
          <div className="sp-modal-box sp-rzp-modal">
            <div className="sp-rzp-header">
              <div>
                <div className="sp-rzp-merchant" id="sp-rzp-checkout-title">
                  {activeOrder.order.merchant_name}
                </div>
                <div className="sp-rzp-order">
                  Order ID: <span className="sp-mono">{activeOrder.order.order_id}</span>
                </div>
              </div>
              <div className="sp-rzp-amount">
                ₹{activeOrder.order.amount_inr.toLocaleString('en-IN')}
              </div>
            </div>

            <div className="sp-modal-body">
              <div className="sp-rzp-payer-meta">
                <span>
                  <strong>{activeOrder.order.student_name}</strong> ({activeOrder.order.reg_no})
                </span>
                <span>
                  {activeOrder.order.phone} · {activeOrder.order.email}
                </span>
                <span>Paying For: {activeOrder.order.summary_title}</span>
              </div>

              <div className="sp-rzp-methods">
                <div className="sp-rzp-methods-lbl">Select Payment Option</div>
                {(['UPI / QR', 'Debit / Credit Card', 'NetBanking'] as const).map((method) => (
                  <button
                    key={method}
                    type="button"
                    className={`sp-rzp-method-btn${checkoutMethod === method ? ' active' : ''}`}
                    onClick={() => setCheckoutMethod(method)}
                  >
                    <span>{method}</span>
                    <ShieldCheck size={15} />
                  </button>
                ))}
              </div>
            </div>

            <div className="sp-modal-footer">
              <button
                type="button"
                className="sp-day-btn"
                disabled={completingPayment}
                onClick={() => setActiveOrder(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-admin-dark sp-btn"
                disabled={completingPayment}
                onClick={() => {
                  const testPayId = `pay_${Date.now().toString(36).toUpperCase()}`;
                  finalizeVerifiedPayment(
                    activeOrder.order.order_id,
                    testPayId,
                    undefined,
                    activeOrder.items,
                    activeOrder.summaryTitle
                  );
                }}
              >
                {completingPayment
                  ? 'Verifying Payment...'
                  : `Complete Payment ₹${activeOrder.order.amount_inr.toLocaleString('en-IN')}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

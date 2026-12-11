import { Notification } from '../models/index.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { NotFoundError } from '../utils/errors.js';
import {
  computeAccountBalance,
  ensureCustomerWalletAccount,
  postWalletTopupJournal
} from '../services/ledgerService.js';
import { runInTransaction } from '../services/paymentService.js';

export async function getCustomerWallet(req, res, next) {
  try {
    if (!req.customer) throw new NotFoundError('Customer profile not found');
    const account = await ensureCustomerWalletAccount(
      req.customer._id,
      req.customer.defaultCurrency
    );
    const liveBalance = await computeAccountBalance(account._id, account.type);
    return sendSuccess(res, {
      data: {
        customer: req.customer,
        wallet: { ...account.toJSON(), liveBalance }
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function topupCustomerWallet(req, res, next) {
  try {
    if (!req.customer) throw new NotFoundError('Customer profile not found');
    const { amount, currency } = req.body;

    const result = await runInTransaction(async (session) => {
      const journal = await postWalletTopupJournal({
        customerId: req.customer._id,
        amount,
        currency,
        description: 'Customer simulated wallet top-up',
        session
      });
      const account = await ensureCustomerWalletAccount(req.customer._id, currency, session);
      const liveBalance = await computeAccountBalance(account._id, account.type, session);
      return { journalRef: journal.journalRef, liveBalance, account };
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Simulated wallet funded',
      data: {
        journalRef: result.journalRef,
        wallet: { ...result.account.toJSON(), liveBalance: result.liveBalance }
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function listMyNotifications(req, res, next) {
  try {
    const filter =
      req.user.role === 'admin'
        ? { $or: [{ recipientUserId: req.user._id }, { recipientRole: 'admin' }] }
        : { recipientUserId: req.user._id };

    const notifications = await Notification.find(filter)
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();

    const unreadCount = await Notification.countDocuments({ ...filter, isRead: false });

    return sendSuccess(res, { data: { notifications, unreadCount } });
  } catch (err) {
    return next(err);
  }
}

export async function markNotificationRead(req, res, next) {
  try {
    await Notification.updateOne(
      { _id: req.params.id, recipientUserId: req.user._id },
      { $set: { isRead: true } }
    );
    return sendSuccess(res, { message: 'Notification marked as read' });
  } catch (err) {
    return next(err);
  }
}

export async function markAllNotificationsRead(req, res, next) {
  try {
    await Notification.updateMany(
      { recipientUserId: req.user._id, isRead: false },
      { $set: { isRead: true } }
    );
    return sendSuccess(res, { message: 'All notifications marked as read' });
  } catch (err) {
    return next(err);
  }
}

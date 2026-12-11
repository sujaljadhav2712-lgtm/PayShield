import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { io } from 'socket.io-client';
import { addToast, bumpRealtimeTick, pushRealtimeNotification } from '../store/uiSlice.js';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;

export function useSocket() {
  const dispatch = useDispatch();
  const accessToken = useSelector((s) => s.auth.accessToken);
  const user = useSelector((s) => s.auth.user);

  useEffect(() => {
    if (!accessToken || !user) return undefined;

    const socket = io(SOCKET_URL, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling']
    });

    socket.on('payment:updated', (payload) => {
      dispatch(bumpRealtimeTick());
      dispatch(
        addToast({
          type: payload.status === 'FAILED' ? 'warning' : 'success',
          title: 'Payment Update',
          message: `Order ${payload.orderId} is now ${payload.status}`
        })
      );
    });

    socket.on('fraud:alert', (payload) => {
      dispatch(bumpRealtimeTick());
      dispatch(
        addToast({
          type: 'error',
          title: `Fraud Alert (${payload.riskLevel})`,
          message: `Alert ${payload.alertId} raised with risk score ${payload.riskScore}/100`
        })
      );
    });

    socket.on('refund:processed', (payload) => {
      dispatch(bumpRealtimeTick());
      dispatch(
        addToast({
          type: 'info',
          title: 'Refund Processed',
          message: `Refund ${payload.refundId} completed for order ${payload.orderId}`
        })
      );
    });

    socket.on('notification:new', (notif) => {
      dispatch(pushRealtimeNotification(notif));
    });

    return () => {
      socket.disconnect();
    };
  }, [accessToken, user, dispatch]);
}

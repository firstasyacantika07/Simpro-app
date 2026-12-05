import { useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { logoutRequest } from '../api/axiosClient';
import LogoutConfirmModal from '../components/LogoutConfirmModal';
import { LogoutConfirmContext } from './logoutConfirmContext';
import { useToast } from './toastContext';

export default function LogoutConfirmProvider({ children }) {
    const navigate = useNavigate();
    const { showSuccess } = useToast();
    const [open, setOpen] = useState(false);
    const [loggingOut, setLoggingOut] = useState(false);
    const inFlightRef = useRef(false);

    const requestLogout = useCallback(() => {
        if (inFlightRef.current) return;
        setOpen((prev) => (prev ? prev : true));
    }, []);

    const handleCancel = useCallback(() => {
        if (inFlightRef.current) return;
        setOpen(false);
    }, []);

    const handleConfirm = useCallback(async () => {
        if (inFlightRef.current) return;
        inFlightRef.current = true;
        setLoggingOut(true);

        try {
            await logoutRequest();
            showSuccess('Anda telah keluar dari akun SIMPRO.');
        } finally {
            inFlightRef.current = false;
            setLoggingOut(false);
            setOpen(false);
            navigate('/login', { replace: true });
        }
    }, [navigate, showSuccess]);

    return (
        <LogoutConfirmContext.Provider value={requestLogout}>
            {children}
            <LogoutConfirmModal
                open={open}
                loading={loggingOut}
                onCancel={handleCancel}
                onConfirm={handleConfirm}
            />
        </LogoutConfirmContext.Provider>
    );
}

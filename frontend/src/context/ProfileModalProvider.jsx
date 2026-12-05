import { useState, useCallback, useMemo } from 'react';
import ProfileEditModal from '../components/ProfileEditModal';
import { ProfileModalContext } from './profileModalContext';

export default function ProfileModalProvider({ children }) {
    const [open, setOpen] = useState(false);

    const openProfileModal = useCallback(() => {
        setOpen(true);
    }, []);

    const closeProfileModal = useCallback(() => {
        setOpen(false);
    }, []);

    const value = useMemo(
        () => ({
            openProfileModal,
            closeProfileModal,
        }),
        [openProfileModal, closeProfileModal]
    );

    return (
        <ProfileModalContext.Provider value={value}>
            {children}
            <ProfileEditModal open={open} onClose={closeProfileModal} />
        </ProfileModalContext.Provider>
    );
}

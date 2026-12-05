import { createContext, useContext } from 'react';

const noop = () => {};

export const ProfileModalContext = createContext({
    openProfileModal: noop,
    closeProfileModal: noop,
});

export function useProfileModal() {
    return useContext(ProfileModalContext);
}

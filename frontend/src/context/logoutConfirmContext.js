import { createContext, useContext } from 'react';

export const LogoutConfirmContext = createContext(() => {});

export function useLogoutConfirmation() {
    return useContext(LogoutConfirmContext);
}

import { createContext, useContext } from 'react';
// Room the floating tab bar covers at the bottom of tab screens; zero on stack screens.
export const TabBarSpace = createContext(0);
export const useTabBarSpace = () => useContext(TabBarSpace);

import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';
export const IS_ADMIN = 'isAdmin';
/** No login needed. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
/** Admins only. */
export const AdminOnly = () => SetMetadata(IS_ADMIN, true);

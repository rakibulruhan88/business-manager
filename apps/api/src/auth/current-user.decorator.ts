import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AuthUser } from '@versity/contracts';
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<{ user: AuthUser }>().user,
);

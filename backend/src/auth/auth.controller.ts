import { Controller, Get } from '@nestjs/common';
import { authLocalEnabled } from '../config/env';

@Controller('auth')
export class AuthController {
  @Get('config')
  config(): { localEnabled: boolean } {
    return { localEnabled: authLocalEnabled() };
  }
}

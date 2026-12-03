import { Module } from '@nestjs/common';
import { UsulanPolicy } from './usulan.policy';

@Module({ providers: [UsulanPolicy], exports: [UsulanPolicy] })
export class UsulanModule {}

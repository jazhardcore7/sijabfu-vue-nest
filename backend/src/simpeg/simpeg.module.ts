import { Module } from '@nestjs/common';
import { SimpegService } from './simpeg.service';

@Module({ providers: [SimpegService], exports: [SimpegService] })
export class SimpegModule {}

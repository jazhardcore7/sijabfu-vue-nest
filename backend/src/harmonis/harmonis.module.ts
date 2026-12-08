import { Module } from '@nestjs/common';
import { HarmonisService } from './harmonis.service';

@Module({ providers: [HarmonisService], exports: [HarmonisService] })
export class HarmonisModule {}

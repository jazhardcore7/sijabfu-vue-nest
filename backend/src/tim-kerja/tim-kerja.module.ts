import { Module } from '@nestjs/common';
import { TimKerjaController } from './tim-kerja.controller';

@Module({ controllers: [TimKerjaController] })
export class TimKerjaModule {}

import { Module } from '@nestjs/common';
import { FileStorageModule } from '../files/file-storage.module';
import { HarmonisModule } from '../harmonis/harmonis.module';
import { AngkaKreditController } from './angka-kredit.controller';
import { AngkaKreditService } from './angka-kredit.service';

@Module({
  imports: [FileStorageModule, HarmonisModule],
  controllers: [AngkaKreditController],
  providers: [AngkaKreditService],
})
export class AngkaKreditModule {}

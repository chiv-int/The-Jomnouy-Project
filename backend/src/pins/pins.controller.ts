import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { PinsService } from './pins.service.js';
import { CreatePinDto } from './dto/create-pin.dto.js';
import { ListPinsQuery } from './dto/list-pins.query.js';

@Controller('pins')
export class PinsController {
  constructor(private readonly pinsService: PinsService) {}

  @Get()
  findAll(@Query() query: ListPinsQuery) {
    return this.pinsService.findAll(query);
  }

  @Post()
  create(@Body() dto: CreatePinDto) {
    return this.pinsService.create(dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', ParseIntPipe) id: number) {
    await this.pinsService.remove(id);
  }
}

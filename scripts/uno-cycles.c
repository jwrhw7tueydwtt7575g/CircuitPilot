// Local validation probe, compiled separately against the system libsimavr.
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sim_avr.h>
#include <sim_hex.h>
#include <avr_uart.h>

static unsigned count, pos;
static uint64_t last;
static int failed;
static char line[64];

static void uart(struct avr_irq_t *irq, uint32_t value, void *context) {
    (void)irq;
    avr_t *avr = context;
    unsigned char c = value & 255;
    if (c == '\r') return;
    if (c != '\n') {
        if (pos >= sizeof line - 1 || !c) failed = 1;
        else line[pos++] = c;
        return;
    }
    line[pos] = 0;
    uint64_t now = avr->cycle;
    printf("%llu %s\n", (unsigned long long)now, line);
    if (strcmp(line, "PULSE") != 0) failed = 1;
    // 16 MHz, 1000 ms +/- 25 ms between complete lines.
    if (count && (now - last < 15600000 || now - last > 16400000)) failed = 1;
    last = now;
    pos = 0;
    count++;
}

int main(int argc, char **argv) {
    if (argc != 2) return 2;
    uint32_t size = 0, start = 0;
    uint8_t *code = read_ihex_file(argv[1], &size, &start);
    if (!code || !size || start || size > 32256) return 2;
    avr_t *avr = avr_make_mcu_by_name("atmega328p");
    if (!avr || avr_init(avr) != 0) return 2;
    avr->frequency = 16000000;
    avr_loadcode(avr, code, size, start);
    free(code);
    avr_irq_t *irq = avr_io_getirq(avr, AVR_IOCTL_UART_GETIRQ('0'), UART_IRQ_OUTPUT);
    if (!irq) return 2;
    avr_irq_register_notify(irq, uart, avr);
    while (!failed && count < 3 && avr->cycle < 64000000) {
        int state = avr_run(avr);
        if (state == cpu_Crashed || state == cpu_Done) break;
    }
    avr_terminate(avr);
    return failed || count != 3;
}

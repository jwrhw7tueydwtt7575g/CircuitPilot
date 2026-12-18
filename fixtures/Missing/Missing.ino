#include <DHT.h>
void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(9600);
}
void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  Serial.println("PULSE");
  delay(500);
  digitalWrite(LED_BUILTIN, LOW);
  delay(500);
}

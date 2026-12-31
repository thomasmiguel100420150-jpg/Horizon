// Decoder for the blocks Apple's system image is packed in, on top of Apple's own (BSD-licensed) lzfse library.
#include <jni.h>
#include <lzfse.h>

/* int Lzfse.decode(byte[] src, int offset, int length, ByteBuffer dst): bytes written, or -1. dst must be a direct buffer. */
JNIEXPORT jint JNICALL Java_app_vessel_core_Lzfse_decode(JNIEnv *env, jclass cls, jbyteArray src, jint offset, jint length, jobject dst)
{
    uint8_t *out = (*env)->GetDirectBufferAddress(env, dst);
    jlong room = (*env)->GetDirectBufferCapacity(env, dst);
    if (!out || room <= 0 || offset < 0 || length < 0 || (jlong)offset + length > (*env)->GetArrayLength(env, src)) return -1;

    jbyte *in = (*env)->GetPrimitiveArrayCritical(env, src, NULL);
    if (!in) return -1;
    size_t n = lzfse_decode_buffer(out, (size_t)room, (const uint8_t *)in + offset, (size_t)length, NULL);
    (*env)->ReleasePrimitiveArrayCritical(env, src, in, JNI_ABORT);
    return n == 0 ? -1 : (jint)n;
}
